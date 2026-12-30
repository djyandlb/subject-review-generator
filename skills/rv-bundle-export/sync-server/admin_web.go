package main

import (
	"bytes"
	"compress/gzip"
	"embed"
	"encoding/json"
	"io"
	"net/http"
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

type SlotSummary struct {
	Hash      string `json:"hash"`
	Rev       int64  `json:"rev"`
	ETag      string `json:"etag"`
	UpdatedAt int64  `json:"updatedAt"`
	RawBytes  int    `json:"rawBytes"`
	GzipBytes int    `json:"gzipBytes"`
	Subjects  int    `json:"subjects"`
	Favorites int    `json:"favorites"`
	Wrong     int    `json:"wrong"`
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
	gzPath, _ := s.pathsForHash(h)
	gz, err := os.ReadFile(gzPath)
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

func summarizeBundle(b map[string]any) (subjects, favs, wrong int) {
	data, ok := b["data"].(map[string]any)
	if !ok {
		return
	}
	seenSubj := map[string]bool{}
	for k, v := range data {
		if strings.HasSuffix(k, "_favorites") {
			if arr, ok := v.([]any); ok {
				favs += len(arr)
				if len(arr) > 0 {
					seenSubj[strings.TrimSuffix(k, "_favorites")] = true
				}
			}
		} else if strings.HasSuffix(k, "_wrongbook") {
			if arr, ok := v.([]any); ok {
				wrong += len(arr)
				if len(arr) > 0 {
					seenSubj[strings.TrimSuffix(k, "_wrongbook")] = true
				}
			}
		} else if strings.HasSuffix(k, "_progress") {
			seenSubj[strings.TrimSuffix(k, "_progress")] = true
		} else if strings.HasSuffix(k, "_done") {
			if arr, ok := v.([]any); ok && len(arr) > 0 {
				seenSubj[strings.TrimSuffix(k, "_done")] = true
			}
		}
	}
	subjects = len(seenSubj)
	return
}

func (s *SyncServer) handleAdminOverview(w http.ResponseWriter, r *http.Request) {
	var slots []SlotSummary
	var totalGzip, totalRaw int
	var totalRevs int64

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
		subj, fav, wr := 0, 0, 0
		if b, berr := s.readBundleByHash(h); berr == nil {
			subj, fav, wr = summarizeBundle(b)
		}
		slots = append(slots, SlotSummary{
			Hash: h, Rev: m.Rev, ETag: m.ETag, UpdatedAt: m.UpdatedAt,
			RawBytes: m.RawBytes, GzipBytes: m.GzipBytes,
			Subjects: subj, Favorites: fav, Wrong: wr,
		})
		totalGzip += m.GzipBytes
		totalRaw += m.RawBytes
		totalRevs += m.Rev
		return nil
	})
	sort.Slice(slots, func(i, j int) bool { return slots[i].UpdatedAt > slots[j].UpdatedAt })

	var ms runtime.MemStats
	runtime.ReadMemStats(&ms)
	writeJSON(w, http.StatusOK, map[string]any{
		"slotCount":      len(slots),
		"totalGzipBytes": totalGzip,
		"totalRawBytes":  totalRaw,
		"totalRevs":      totalRevs,
		"uptimeSec":      int64(time.Since(bootTime).Seconds()),
		"memMB":          float64(ms.Alloc) / 1048576.0,
		"slots":          slots,
	})
}

func (s *SyncServer) handleAdminSlotView(w http.ResponseWriter, r *http.Request) {
	h := strings.TrimSpace(r.URL.Query().Get("hash"))
	if !hash64Re.MatchString(h) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "无效槽位标识"})
		return
	}
	b, err := s.readBundleByHash(h)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "槽位不存在"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"hash": h, "bundle": b})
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
	s.mu.Lock()
	defer s.mu.Unlock()
	gzPath, metaPath := s.pathsForHash(body.Hash)
	_ = os.Remove(gzPath)
	_ = os.Remove(metaPath)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}
