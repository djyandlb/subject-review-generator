package main

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"embed"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"sort"
	"strings"
	"time"
)

//go:embed web/admin.html
var adminFS embed.FS

var (
	bootTime = time.Now()
	hash64Re = regexp.MustCompile(`^[a-f0-9]{64}$`)
)

type SlotSubjectStat struct {
	Name        string `json:"name"`
	Favorites   int    `json:"favorites"`
	Wrong       int    `json:"wrong"`
	Done        int    `json:"done"`
	HasProgress bool   `json:"hasProgress"`
	Chapter     string `json:"chapter,omitempty"`
}

type SlotSummary struct {
	Hash           string   `json:"hash"`
	Rev            int64    `json:"rev"`
	ETag           string   `json:"etag"`
	UpdatedAt      int64    `json:"updatedAt"`
	RawBytes       int      `json:"rawBytes"`
	GzipBytes      int      `json:"gzipBytes"`
	CompressionPct float64  `json:"compressionPct"`
	Subjects       int      `json:"subjects"`
	Favorites      int      `json:"favorites"`
	Wrong          int      `json:"wrong"`
	Done           int      `json:"done"`
	OnlineClients  int      `json:"onlineClients"`
	LastPage       string   `json:"lastPage,omitempty"`
	SubjectList    []string `json:"subjectList,omitempty"`
}

type GlobalSubjectStat struct {
	Name      string `json:"name"`
	Slots     int    `json:"slots"`
	Favorites int    `json:"favorites"`
	Wrong     int    `json:"wrong"`
	Done      int    `json:"done"`
	Activity  int    `json:"activity"`
}

func (s *SyncServer) handleAdminRoute(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("X-Frame-Options", "DENY")
	rawPath := r.URL.Path
	if rawPath == "/admin" {
		http.Redirect(w, r, "/admin/", http.StatusMovedPermanently)
		return
	}
	sub := strings.TrimPrefix(rawPath, "/admin")
	if sub == "/" || sub == "/index.html" {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
			return
		}
		html, err := adminFS.ReadFile("web/admin.html")
		if err != nil {
			http.Error(w, "admin ui missing", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		if r.Method == http.MethodGet {
			_, _ = w.Write(html)
		}
		return
	}

	switch sub {
	case "/api/status":
		if r.Method != http.MethodGet {
			writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
			return
		}
		initd := s.auth.IsInitialized()
		authed := initd && s.auth.ValidateSession(s.extractAdminSID(r))
		writeJSON(w, http.StatusOK, map[string]any{"initialized": initd, "authenticated": authed})
		return
	case "/api/setup":
		if r.Method != http.MethodPost {
			writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
			return
		}
		var body struct {
			Password string `json:"password"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "请求格式无效"})
			return
		}
		code, msg := s.auth.SetupPassword(body.Password)
		if code != http.StatusOK {
			writeJSON(w, code, map[string]any{"error": msg})
			return
		}
		sid, err := s.auth.CreateSession()
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "创建会话失败"})
			return
		}
		s.setAdminCookie(w, r, sid)
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
		return
	case "/api/login":
		if r.Method != http.MethodPost {
			writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
			return
		}
		if !s.auth.IsInitialized() {
			writeJSON(w, http.StatusConflict, map[string]any{"error": "请先设置管理员密码", "initialized": false})
			return
		}
		var body struct {
			Password string `json:"password"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "请求格式无效"})
			return
		}
		ok, limited := s.auth.VerifyPassword(clientIP(r), body.Password)
		if limited {
			writeJSON(w, http.StatusTooManyRequests, map[string]any{"error": "密码尝试过多，请 10 分钟后再试"})
			return
		}
		if !ok {
			writeJSON(w, http.StatusUnauthorized, map[string]any{"error": "管理员密码不正确"})
			return
		}
		sid, err := s.auth.CreateSession()
		if err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "创建会话失败"})
			return
		}
		s.setAdminCookie(w, r, sid)
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
		return
	case "/api/logout":
		if r.Method != http.MethodPost {
			writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
			return
		}
		s.auth.DeleteSession(s.extractAdminSID(r))
		s.clearAdminCookie(w, r)
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
		return
	}

	if !strings.HasPrefix(sub, "/api/") {
		http.NotFound(w, r)
		return
	}
	sid := s.extractAdminSID(r)
	if !s.auth.IsInitialized() || !s.auth.ValidateSession(sid) {
		writeJSON(w, http.StatusUnauthorized, map[string]any{"error": "unauthorized", "initialized": s.auth.IsInitialized()})
		return
	}

	switch sub {
	case "/api/password":
		if r.Method != http.MethodPost {
			writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
			return
		}
		var body struct {
			CurrentPassword string `json:"currentPassword"`
			NewPassword     string `json:"newPassword"`
		}
		if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"error": "请求格式无效"})
			return
		}
		code, msg := s.auth.ChangePassword(body.CurrentPassword, body.NewPassword, sid)
		if code != http.StatusOK {
			writeJSON(w, code, map[string]any{"error": msg})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{"ok": true})
	case "/api/overview":
		s.handleAdminOverview(w, r)
	case "/api/slot":
		s.handleAdminSlotView(w, r)
	case "/api/slot/delete":
		s.handleAdminSlotDelete(w, r)
	case "/api/slot/kick":
		s.handleAdminSlotKick(w, r)
	case "/api/maintenance":
		s.handleAdminMaintenance(w, r)
	case "/api/export":
		s.handleAdminExport(w, r)
	case "/api/events":
		s.handleAdminEvents(w, r)
	default:
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "not found"})
	}
}

func (s *SyncServer) extractAdminSID(r *http.Request) string {
	c, err := r.Cookie(adminCookieName)
	if err != nil {
		return ""
	}
	return strings.TrimSpace(c.Value)
}

func (s *SyncServer) setAdminCookie(w http.ResponseWriter, r *http.Request, sid string) {
	http.SetCookie(w, &http.Cookie{
		Name:     adminCookieName,
		Value:    sid,
		Path:     "/admin",
		MaxAge:   int(adminSessionTTL.Seconds()),
		HttpOnly: true,
		Secure:   isHTTPSRequest(r),
		SameSite: http.SameSiteLaxMode,
	})
}

func (s *SyncServer) clearAdminCookie(w http.ResponseWriter, r *http.Request) {
	http.SetCookie(w, &http.Cookie{
		Name:     adminCookieName,
		Value:    "",
		Path:     "/admin",
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   isHTTPSRequest(r),
		SameSite: http.SameSiteLaxMode,
	})
}

func (s *SyncServer) readBundleByHash(h string) (map[string]any, error) {
	_, gz, err := s.loadSlot(h)
	if err != nil {
		return nil, err
	}
	gr, err := gzip.NewReader(bytes.NewReader(gz))
	if err != nil {
		return nil, err
	}
	defer gr.Close()
	raw, err := io.ReadAll(io.LimitReader(gr, maxRawPayloadBytes+1))
	if err != nil {
		return nil, err
	}
	var out map[string]any
	if err := json.Unmarshal(raw, &out); err != nil {
		return nil, err
	}
	return out, nil
}

func parseLastPageSubject(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	if decoded, err := url.PathUnescape(raw); err == nil {
		raw = decoded
	}
	idx := strings.Index(raw, "/data/")
	if idx < 0 {
		return ""
	}
	rest := raw[idx+len("/data/"):]
	if slash := strings.IndexByte(rest, '/'); slash > 0 {
		return rest[:slash]
	}
	return strings.TrimSuffix(rest, "/index.html")
}

func analyzeBundle(b map[string]any) (subjStats []SlotSubjectStat, favs, wrong, done int, lastPage string) {
	data, ok := b["data"].(map[string]any)
	if !ok {
		return
	}
	bySubj := map[string]*SlotSubjectStat{}
	ensure := func(name string) *SlotSubjectStat {
		name = strings.TrimSpace(name)
		if name == "" {
			return nil
		}
		st, exists := bySubj[name]
		if !exists {
			st = &SlotSubjectStat{Name: name}
			bySubj[name] = st
		}
		return st
	}

	if lp, ok := data["rv-last-page"].(string); ok {
		lastPage = parseLastPageSubject(lp)
	}

	for k, v := range data {
		if strings.HasSuffix(k, "_favorites") {
			if arr, ok := v.([]any); ok {
				favs += len(arr)
				if len(arr) > 0 {
					if st := ensure(strings.TrimSuffix(k, "_favorites")); st != nil {
						st.Favorites = len(arr)
					}
				}
			}
		} else if strings.HasSuffix(k, "_wrongbook") {
			if arr, ok := v.([]any); ok {
				wrong += len(arr)
				if len(arr) > 0 {
					if st := ensure(strings.TrimSuffix(k, "_wrongbook")); st != nil {
						st.Wrong = len(arr)
					}
				}
			}
		} else if strings.HasSuffix(k, "_done") {
			if arr, ok := v.([]any); ok {
				done += len(arr)
				if len(arr) > 0 {
					if st := ensure(strings.TrimSuffix(k, "_done")); st != nil {
						st.Done = len(arr)
					}
				}
			}
		} else if strings.HasSuffix(k, "_progress") {
			if st := ensure(strings.TrimSuffix(k, "_progress")); st != nil {
				st.HasProgress = true
				if pm, ok := v.(map[string]any); ok {
					if ch, ok := pm["activeCategoryId"].(string); ok && ch != "" {
						st.Chapter = ch
					}
				}
			}
		}
	}

	subjStats = make([]SlotSubjectStat, 0, len(bySubj))
	for _, st := range bySubj {
		subjStats = append(subjStats, *st)
	}
	sort.Slice(subjStats, func(i, j int) bool {
		si := subjStats[i].Done + subjStats[i].Wrong*2 + subjStats[i].Favorites*2
		sj := subjStats[j].Done + subjStats[j].Wrong*2 + subjStats[j].Favorites*2
		if si != sj {
			return si > sj
		}
		return subjStats[i].Name < subjStats[j].Name
	})
	return
}

func (s *SyncServer) handleAdminOverview(w http.ResponseWriter, r *http.Request) {
	var slots []SlotSummary
	var totalGzip, totalRaw, totalFav, totalWrong, totalDone int
	var totalRevs int64
	globalSubj := map[string]*GlobalSubjectStat{}

	_ = filepath.Walk(s.dataDir, func(p string, info os.FileInfo, err error) error {
		if err != nil || info.IsDir() || !strings.HasSuffix(info.Name(), ".meta.json") {
			return nil
		}
		h := strings.TrimSuffix(info.Name(), ".meta.json")
		if !hash64Re.MatchString(h) {
			return nil
		}
		rawMeta, rerr := os.ReadFile(p)
		if rerr != nil {
			return nil
		}
		var m SyncMeta
		if json.Unmarshal(rawMeta, &m) != nil {
			return nil
		}
		var subjList []string
		fav, wr, dn := 0, 0, 0
		lastPage := ""
		if b, berr := s.readBundleByHash(h); berr == nil {
			sStats, f, wCnt, dCnt, lp := analyzeBundle(b)
			fav, wr, dn, lastPage = f, wCnt, dCnt, lp
			for _, st := range sStats {
				subjList = append(subjList, st.Name)
				gs, ok := globalSubj[st.Name]
				if !ok {
					gs = &GlobalSubjectStat{Name: st.Name}
					globalSubj[st.Name] = gs
				}
				gs.Slots++
				gs.Favorites += st.Favorites
				gs.Wrong += st.Wrong
				gs.Done += st.Done
				gs.Activity += st.Favorites + st.Wrong + st.Done + 1
			}
		}
		compPct := 0.0
		if m.RawBytes > 0 && m.RawBytes >= m.GzipBytes {
			compPct = float64(int((float64(m.RawBytes-m.GzipBytes)*100.0/float64(m.RawBytes))*10+0.5)) / 10.0
		}
		slots = append(slots, SlotSummary{
			Hash: h, Rev: m.Rev, ETag: m.ETag, UpdatedAt: m.UpdatedAt,
			RawBytes: m.RawBytes, GzipBytes: m.GzipBytes, CompressionPct: compPct,
			Subjects: len(subjList), Favorites: fav, Wrong: wr, Done: dn,
			OnlineClients: s.slotOnlineCount(h),
			LastPage:      lastPage,
			SubjectList:   subjList,
		})
		totalGzip += m.GzipBytes
		totalRaw += m.RawBytes
		totalFav += fav
		totalWrong += wr
		totalDone += dn
		totalRevs += m.Rev
		return nil
	})
	sort.Slice(slots, func(i, j int) bool {
		if slots[i].OnlineClients != slots[j].OnlineClients {
			return slots[i].OnlineClients > slots[j].OnlineClients
		}
		return slots[i].UpdatedAt > slots[j].UpdatedAt
	})

	subjRank := make([]GlobalSubjectStat, 0, len(globalSubj))
	for _, gs := range globalSubj {
		subjRank = append(subjRank, *gs)
	}
	sort.Slice(subjRank, func(i, j int) bool {
		if subjRank[i].Activity != subjRank[j].Activity {
			return subjRank[i].Activity > subjRank[j].Activity
		}
		return subjRank[i].Name < subjRank[j].Name
	})

	onlineSSE, onlineSlots := s.onlineSSEStats()
	stats, hourly, recent := s.metrics.Snapshot(onlineSSE)

	var ms runtime.MemStats
	runtime.ReadMemStats(&ms)
	writeJSON(w, http.StatusOK, map[string]any{
		"slotCount":      len(slots),
		"onlineSSE":      onlineSSE,
		"onlineSlots":    onlineSlots,
		"totalGzipBytes": totalGzip,
		"totalRawBytes":  totalRaw,
		"totalRevs":      totalRevs,
		"totalFavorites": totalFav,
		"totalWrong":     totalWrong,
		"totalDone":      totalDone,
		"uptimeSec":      int64(time.Since(bootTime).Seconds()),
		"memMB":          float64(ms.Alloc) / 1048576.0,
		"slots":          slots,
		"stats":          stats,
		"hourly":         hourly,
		"subjectStats":   subjRank,
		"recentEvents":   recent,
		"runtime": map[string]any{
			"goVersion":      runtime.Version(),
			"numCPU":         runtime.NumCPU(),
			"goroutines":     runtime.NumGoroutine(),
			"heapAllocMB":    float64(int((float64(ms.HeapAlloc)/1048576.0)*100+0.5)) / 100.0,
			"sysMB":          float64(int((float64(ms.Sys)/1048576.0)*100+0.5)) / 100.0,
			"numGC":          ms.NumGC,
			"cacheEntries":   s.cache.Len(),
			"cacheCapacity":  maxCacheEntries,
			"adminSessions":  s.auth.ActiveSessionCount(),
			"rateLimitPerMin": rateLimitPerMin,
			"maxSSEPerSlot":  maxSSEPerSlot,
		},
	})
}

func (s *SyncServer) handleAdminSlotView(w http.ResponseWriter, r *http.Request) {
	h := strings.TrimSpace(r.URL.Query().Get("hash"))
	if !hash64Re.MatchString(h) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "无效槽位标识"})
		return
	}
	meta, _, err := s.loadSlot(h)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "槽位不存在"})
		return
	}
	b, err := s.readBundleByHash(h)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "槽位数据读取失败"})
		return
	}
	subjStats, favs, wrong, done, lastPage := analyzeBundle(b)
	writeJSON(w, http.StatusOK, map[string]any{
		"hash":          h,
		"meta":          meta,
		"onlineClients": s.slotOnlineCount(h),
		"lastPage":      lastPage,
		"favorites":     favs,
		"wrong":         wrong,
		"done":          done,
		"subjects":      subjStats,
		"bundle":        b,
	})
}

func (s *SyncServer) handleAdminSlotDelete(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
		return
	}
	var body struct {
		Hash string `json:"hash"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body); err != nil || !hash64Re.MatchString(body.Hash) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "无效槽位标识"})
		return
	}
	mu := s.slotMutex(body.Hash)
	mu.Lock()
	gzPath, metaPath := s.pathsForHash(body.Hash)
	_ = os.Remove(gzPath)
	_ = os.Remove(metaPath)
	s.cache.Delete(body.Hash)
	mu.Unlock()
	kicked := s.kickSlotSSE(body.Hash)
	s.metrics.RecordEvent("ADMIN_DEL", body.Hash, http.StatusOK, 0, 0, 0, clientIP(r), "kicked "+itoa64(int64(kicked)))
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "kicked": kicked})
}

func (s *SyncServer) handleAdminSlotKick(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
		return
	}
	var body struct {
		Hash string `json:"hash"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body); err != nil || !hash64Re.MatchString(body.Hash) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "无效槽位标识"})
		return
	}
	kicked := s.kickSlotSSE(body.Hash)
	s.metrics.RecordEvent("ADMIN_KICK", body.Hash, http.StatusOK, 0, 0, 0, clientIP(r), "disconnected "+itoa64(int64(kicked)))
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "kicked": kicked})
}

func (s *SyncServer) handleAdminMaintenance(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
		return
	}
	var body struct {
		Action string `json:"action"`
		Days   int    `json:"days"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "请求格式无效"})
		return
	}
	switch body.Action {
	case "gc":
		s.cache.Clear()
		runtime.GC()
		var ms runtime.MemStats
		runtime.ReadMemStats(&ms)
		writeJSON(w, http.StatusOK, map[string]any{
			"ok":          true,
			"message":     "已完成内存 GC 并重置热缓存",
			"heapAllocMB": float64(int((float64(ms.HeapAlloc)/1048576.0)*100+0.5)) / 100.0,
		})
	case "clear_events":
		s.metrics.ClearEvents()
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "message": "已清空实时活动流水"})
	case "prune_empty":
		days := body.Days
		if days < 0 {
			days = 0
		}
		cutoff := time.Now().Add(-time.Duration(days) * 24 * time.Hour).UnixMilli()
		pruned := 0
		_ = filepath.Walk(s.dataDir, func(p string, info os.FileInfo, err error) error {
			if err != nil || info.IsDir() || !strings.HasSuffix(info.Name(), ".meta.json") {
				return nil
			}
			h := strings.TrimSuffix(info.Name(), ".meta.json")
			if !hash64Re.MatchString(h) {
				return nil
			}
			if s.slotOnlineCount(h) > 0 {
				return nil
			}
			mu := s.slotMutex(h)
			mu.Lock()
			defer mu.Unlock()
			rawMeta, rerr := os.ReadFile(p)
			if rerr != nil {
				return nil
			}
			var m SyncMeta
			if json.Unmarshal(rawMeta, &m) != nil {
				return nil
			}
			if days > 0 && m.UpdatedAt > cutoff {
				return nil
			}
			if b, berr := s.readBundleByHash(h); berr == nil {
				sStats, fav, wr, dn, _ := analyzeBundle(b)
				if len(sStats) == 0 && fav == 0 && wr == 0 && dn == 0 {
					gzPath, metaPath := s.pathsForHash(h)
					_ = os.Remove(gzPath)
					_ = os.Remove(metaPath)
					s.cache.Delete(h)
					pruned++
				}
			}
			return nil
		})
		writeJSON(w, http.StatusOK, map[string]any{
			"ok":      true,
			"pruned":  pruned,
			"message": "已清理 " + itoa64(int64(pruned)) + " 个无记录空槽位",
		})
	default:
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "未知维护指令"})
	}
}

func (s *SyncServer) handleAdminExport(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
		return
	}
	rc := http.NewResponseController(w)
	_ = rc.SetWriteDeadline(time.Time{})

	filename := "review-sync-backup-" + time.Now().Format("20060102-1504") + ".tar.gz"
	w.Header().Set("Content-Type", "application/gzip")
	w.Header().Set("Content-Disposition", `attachment; filename="`+filename+`"`)

	gw := gzip.NewWriter(w)
	tw := tar.NewWriter(gw)

	_ = filepath.Walk(s.dataDir, func(p string, info os.FileInfo, err error) error {
		if err != nil || info.IsDir() {
			return nil
		}
		if !strings.HasSuffix(info.Name(), ".json.gz") && !strings.HasSuffix(info.Name(), ".meta.json") {
			return nil
		}
		rel, rerr := filepath.Rel(s.dataDir, p)
		if rerr != nil {
			return nil
		}
		data, rerr := os.ReadFile(p)
		if rerr != nil {
			return nil
		}
		hdr := &tar.Header{
			Name:    "data/" + filepath.ToSlash(rel),
			Size:    int64(len(data)),
			Mode:    0600,
			ModTime: info.ModTime(),
		}
		if err := tw.WriteHeader(hdr); err != nil {
			return err
		}
		_, err = tw.Write(data)
		return err
	})

	_ = tw.Close()
	_ = gw.Close()
}

func (s *SyncServer) handleAdminEvents(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
		return
	}
	flusher, ok := w.(http.Flusher)
	if !ok {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "streaming unsupported"})
		return
	}
	rc := http.NewResponseController(w)
	_ = rc.SetWriteDeadline(time.Time{})

	w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache, no-store, must-revalidate")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)

	_, _ = w.Write([]byte("retry: 4000\nevent: ready\ndata: {}\n\n"))
	flusher.Flush()

	ch, unsub := s.metrics.SubscribeAdmin()
	defer unsub()

	ticker := time.NewTicker(25 * time.Second)
	defer ticker.Stop()

	ctx := r.Context()
	for {
		select {
		case <-ctx.Done():
			return
		case ev := <-ch:
			b, _ := json.Marshal(ev)
			if _, err := w.Write([]byte("event: activity\ndata: " + string(b) + "\n\n")); err != nil {
				return
			}
			flusher.Flush()
		case <-ticker.C:
			if _, err := w.Write([]byte(": ping\n\n")); err != nil {
				return
			}
			flusher.Flush()
		}
	}
}
