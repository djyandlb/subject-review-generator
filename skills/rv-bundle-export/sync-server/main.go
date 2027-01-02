package main

import (
	"bytes"
	"compress/gzip"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

const (
	maxRawPayloadBytes  = 1024 * 1024                       // 1 MB uncompressed cap
	maxWirePayloadBytes = 512 * 1024                        // 512 KB compressed cap
	codeAlphabet        = "23456789ABCDEFGHJKMNPQRSTUVWXYZ" // 31 unambiguous chars (~59.4 bits entropy for 12 chars)
	rateLimitPerMin     = 120
	maxSSEPerSlot       = 32
)

var syncCodeRe = regexp.MustCompile(`^RV-[23456789A-HJ-NP-Z]{4}-[23456789A-HJ-NP-Z]{4}-[23456789A-HJ-NP-Z]{4}$`)

type SyncMeta struct {
	Rev       int64  `json:"rev"`
	ETag      string `json:"etag"`
	UpdatedAt int64  `json:"updatedAt"`
	RawBytes  int    `json:"rawBytes"`
	GzipBytes int    `json:"gzipBytes"`
}

type rateBucket struct {
	count   int
	resetAt time.Time
}

type sseNotice struct {
	Rev       int64  `json:"rev"`
	ETag      string `json:"etag"`
	UpdatedAt int64  `json:"updatedAt"`
	ClientID  string `json:"clientId,omitempty"`
	Kicked    bool   `json:"-"`
}

type sseClient struct {
	ch       chan sseNotice
	clientID string
	ip       string
	joinedAt time.Time
}

type SyncServer struct {
	dataDir   string
	auth      *AdminAuth
	cache     *SlotCache
	metrics   *SyncMetrics
	slotLocks [64]sync.Mutex // sharded per-slot locks to avoid blocking unrelated slots
	rateMu    sync.Mutex
	rates     map[string]rateBucket
	subMu     sync.Mutex
	subs      map[string]map[*sseClient]struct{}
}

func (s *SyncServer) slotMutex(h string) *sync.Mutex {
	var idx uint32
	for i := 0; i < len(h) && i < 8; i++ {
		idx = idx*31 + uint32(h[i])
	}
	return &s.slotLocks[idx%uint32(len(s.slotLocks))]
}

func envOr(key, fb string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fb
}

func main() {
	listenAddr := envOr("LISTEN_ADDR", "127.0.0.1:18095")
	dataDir := envOr("DATA_DIR", "/opt/review-sync/data")
	if err := os.MkdirAll(dataDir, 0700); err != nil {
		log.Fatalf("create data dir failed: %v", err)
	}

	passwordFile := envOr("PASSWORD_FILE", "/opt/review-sync/admin_password")
	ss := &SyncServer{
		dataDir: dataDir,
		auth:    NewAdminAuth(passwordFile),
		cache:   NewSlotCache(),
		metrics: NewSyncMetrics(),
		rates:   make(map[string]rateBucket),
		subs:    make(map[string]map[*sseClient]struct{}),
	}
	ss.cleanupOrphanTmpFiles()
	go ss.backgroundJanitor()

	srv := &http.Server{
		Addr:              listenAddr,
		Handler:           ss,
		ReadHeaderTimeout: 8 * time.Second,
		ReadTimeout:       20 * time.Second,
		WriteTimeout:      20 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	log.Printf("review-sync v2 listening on %s (dataDir=%s)", listenAddr, dataDir)
	if err := srv.ListenAndServe(); err != nil {
		log.Fatalf("server stopped: %v", err)
	}
}

func (s *SyncServer) cleanupOrphanTmpFiles() {
	removed := 0
	_ = filepath.Walk(s.dataDir, func(p string, info os.FileInfo, err error) error {
		if err != nil || info.IsDir() {
			return nil
		}
		if strings.HasSuffix(info.Name(), ".tmp") {
			if os.Remove(p) == nil {
				removed++
			}
		}
		return nil
	})
	if removed > 0 {
		log.Printf("cleaned %d orphan .tmp files on boot", removed)
	}
}

func (s *SyncServer) backgroundJanitor() {
	ticker := time.NewTicker(5 * time.Minute)
	defer ticker.Stop()
	for range ticker.C {
		now := time.Now()
		s.rateMu.Lock()
		for k, v := range s.rates {
			if now.After(v.resetAt) {
				delete(s.rates, k)
			}
		}
		s.rateMu.Unlock()
		s.auth.CleanupExpired()
	}
}

func (s *SyncServer) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")

	if origin := strings.TrimSpace(r.Header.Get("Origin")); origin != "" {
		w.Header().Set("Access-Control-Allow-Origin", origin)
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Content-Encoding, X-Sync-Code, X-Sync-Client, If-None-Match")
		w.Header().Set("Access-Control-Expose-Headers", "ETag, X-Sync-Rev, X-Sync-Updated, X-Sync-Gzip-Bytes, X-Sync-Raw-Bytes")
	}
	if r.Method == http.MethodOptions {
		w.WriteHeader(http.StatusNoContent)
		return
	}

	if r.URL.Path == "/admin" || strings.HasPrefix(r.URL.Path, "/admin/") {
		s.handleAdminRoute(w, r)
		return
	}

	path := strings.TrimPrefix(r.URL.Path, "/api/sync")
	if path == "" {
		path = "/"
	}

	if path == "/healthz" {
		online, onlineSlots := s.onlineSSEStats()
		writeJSON(w, http.StatusOK, map[string]any{
			"status":      "ok",
			"onlineSSE":   online,
			"onlineSlots": onlineSlots,
			"uptimeSec":   int64(time.Since(bootTime).Seconds()),
		})
		return
	}

	ip := clientIP(r)
	if !s.allowRate(ip) {
		s.metrics.RecordEvent("RATE_LIMIT", "", http.StatusTooManyRequests, 0, 0, 0, ip, path)
		writeJSON(w, http.StatusTooManyRequests, map[string]any{"error": "请求过于频繁，请稍后再试"})
		return
	}

	switch path {
	case "/create":
		s.handleCreate(w, r)
	case "/push":
		s.handlePush(w, r)
	case "/pull":
		s.handlePull(w, r)
	case "/meta":
		s.handleMeta(w, r)
	case "/events":
		s.handleEvents(w, r)
	default:
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "not found"})
	}
}

func (s *SyncServer) allowRate(ip string) bool {
	now := time.Now()
	s.rateMu.Lock()
	defer s.rateMu.Unlock()
	if len(s.rates) > 2048 {
		for k, v := range s.rates {
			if now.After(v.resetAt) {
				delete(s.rates, k)
			}
		}
	}
	b := s.rates[ip]
	if b.resetAt.IsZero() || now.After(b.resetAt) {
		s.rates[ip] = rateBucket{count: 1, resetAt: now.Add(time.Minute)}
		return true
	}
	if b.count >= rateLimitPerMin {
		return false
	}
	b.count++
	s.rates[ip] = b
	return true
}

func clientIP(r *http.Request) string {
	if xff := strings.TrimSpace(r.Header.Get("X-Forwarded-For")); xff != "" {
		if i := strings.IndexByte(xff, ','); i > 0 {
			return strings.TrimSpace(xff[:i])
		}
		return xff
	}
	h, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil {
		return h
	}
	return r.RemoteAddr
}

func generateSyncCode() (string, error) {
	buf := make([]byte, 12)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	chars := make([]byte, 12)
	n := byte(len(codeAlphabet))
	for i, b := range buf {
		chars[i] = codeAlphabet[b%n]
	}
	return "RV-" + string(chars[0:4]) + "-" + string(chars[4:8]) + "-" + string(chars[8:12]), nil
}

func normalizeCode(raw string) string {
	c := strings.ToUpper(strings.TrimSpace(raw))
	c = strings.ReplaceAll(c, " ", "")
	if len(c) == 12 && !strings.Contains(c, "-") {
		c = "RV-" + c[0:4] + "-" + c[4:8] + "-" + c[8:12]
	} else if len(c) == 14 && strings.HasPrefix(c, "RV") && !strings.Contains(c, "-") {
		c = "RV-" + c[2:6] + "-" + c[6:10] + "-" + c[10:14]
	}
	return c
}

func codeHash(code string) string {
	sum := sha256.Sum256([]byte("review-sync-v1:" + code))
	return hex.EncodeToString(sum[:])
}

func (s *SyncServer) pathsForHash(h string) (gzPath, metaPath string) {
	sub := filepath.Join(s.dataDir, h[:2])
	return filepath.Join(sub, h+".json.gz"), filepath.Join(sub, h+".meta.json")
}

func (s *SyncServer) loadSlot(h string) (SyncMeta, []byte, error) {
	if meta, gz, ok := s.cache.Get(h); ok {
		s.metrics.RecordCacheHit(true)
		return meta, gz, nil
	}
	s.metrics.RecordCacheHit(false)
	gzPath, metaPath := s.pathsForHash(h)
	rawMeta, err := os.ReadFile(metaPath)
	if err != nil {
		return SyncMeta{}, nil, err
	}
	var meta SyncMeta
	if err := json.Unmarshal(rawMeta, &meta); err != nil {
		return SyncMeta{}, nil, err
	}
	gzData, err := os.ReadFile(gzPath)
	if err != nil {
		return SyncMeta{}, nil, err
	}
	s.cache.Put(h, meta, gzData)
	return meta, gzData, nil
}

func readAndCompressPayload(r *http.Request) (gzBytes []byte, rawLen int, etag string, err error) {
	isGzip := strings.Contains(strings.ToLower(r.Header.Get("Content-Encoding")), "gzip")
	limit := int64(maxRawPayloadBytes)
	if isGzip {
		limit = int64(maxWirePayloadBytes)
	}
	wire, err := io.ReadAll(io.LimitReader(r.Body, limit+1))
	if err != nil {
		return nil, 0, "", errors.New("读取请求体失败")
	}
	if int64(len(wire)) > limit {
		return nil, 0, "", errors.New("同步数据体积超过限制")
	}

	var raw []byte
	if isGzip {
		gr, gerr := gzip.NewReader(bytes.NewReader(wire))
		if gerr != nil {
			return nil, 0, "", errors.New("gzip 数据格式无效")
		}
		raw, err = io.ReadAll(io.LimitReader(gr, maxRawPayloadBytes+1))
		_ = gr.Close()
		if err != nil {
			return nil, 0, "", errors.New("gzip 解压失败")
		}
		if len(raw) > maxRawPayloadBytes {
			return nil, 0, "", errors.New("解压后数据体积超限")
		}
	} else {
		raw = wire
	}

	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 {
		trimmed = []byte(`{"v":1,"data":{}}`)
	}
	if !json.Valid(trimmed) {
		return nil, 0, "", errors.New("同步数据必须是合法 JSON")
	}

	var out bytes.Buffer
	gw, _ := gzip.NewWriterLevel(&out, gzip.DefaultCompression)
	if _, err := gw.Write(trimmed); err != nil {
		return nil, 0, "", errors.New("压缩存储失败")
	}
	if err := gw.Close(); err != nil {
		return nil, 0, "", errors.New("压缩结束失败")
	}

	sum := sha256.Sum256(trimmed)
	etag = hex.EncodeToString(sum[:8])
	return out.Bytes(), len(trimmed), etag, nil
}

func (s *SyncServer) writeBundleLocked(h string, gzBytes []byte, rawLen int, etag string) (SyncMeta, bool, error) {
	gzPath, metaPath := s.pathsForHash(h)
	if err := os.MkdirAll(filepath.Dir(gzPath), 0700); err != nil {
		return SyncMeta{}, false, err
	}

	var prev SyncMeta
	if cm, _, ok := s.cache.Get(h); ok {
		prev = cm
	} else if rawMeta, err := os.ReadFile(metaPath); err == nil {
		_ = json.Unmarshal(rawMeta, &prev)
	}

	if prev.Rev > 0 && prev.ETag == etag {
		if _, err := os.Stat(gzPath); err == nil {
			return prev, false, nil
		}
	}

	meta := SyncMeta{
		Rev:       prev.Rev + 1,
		ETag:      etag,
		UpdatedAt: time.Now().UnixMilli(),
		RawBytes:  rawLen,
		GzipBytes: len(gzBytes),
	}

	tmpGz := gzPath + ".tmp"
	if err := os.WriteFile(tmpGz, gzBytes, 0600); err != nil {
		return SyncMeta{}, false, err
	}
	if err := os.Rename(tmpGz, gzPath); err != nil {
		_ = os.Remove(tmpGz)
		return SyncMeta{}, false, err
	}

	metaRaw, _ := json.Marshal(meta)
	tmpMeta := metaPath + ".tmp"
	if err := os.WriteFile(tmpMeta, metaRaw, 0600); err != nil {
		return SyncMeta{}, false, err
	}
	if err := os.Rename(tmpMeta, metaPath); err != nil {
		_ = os.Remove(tmpMeta)
		return SyncMeta{}, false, err
	}
	s.cache.Put(h, meta, gzBytes)
	return meta, true, nil
}

func (s *SyncServer) handleCreate(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
		return
	}
	gzBytes, rawLen, etag, err := readAndCompressPayload(r)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
		return
	}

	var code, h string
	var meta SyncMeta
	for tries := 0; tries < 8; tries++ {
		c, gerr := generateSyncCode()
		if gerr != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "无法生成同步码"})
			return
		}
		ch := codeHash(c)
		mu := s.slotMutex(ch)
		mu.Lock()
		_, metaPath := s.pathsForHash(ch)
		if _, err := os.Stat(metaPath); errors.Is(err, os.ErrNotExist) {
			meta, _, err = s.writeBundleLocked(ch, gzBytes, rawLen, etag)
			mu.Unlock()
			if err != nil {
				s.metrics.RecordEvent("CREATE", ch, http.StatusInternalServerError, time.Since(start), 0, 0, clientIP(r), "write failed")
				writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "写入云端存储失败"})
				return
			}
			code, h = c, ch
			break
		}
		mu.Unlock()
	}
	if code == "" {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "同步码分配冲突，请重试"})
		return
	}
	s.metrics.RecordEvent("CREATE", h, http.StatusOK, time.Since(start), meta.RawBytes, meta.GzipBytes, clientIP(r), "rev #1")
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":        true,
		"code":      code,
		"rev":       meta.Rev,
		"etag":      meta.ETag,
		"updatedAt": meta.UpdatedAt,
		"rawBytes":  meta.RawBytes,
		"gzipBytes": meta.GzipBytes,
	})
}

func extractCodeFromRequest(r *http.Request) string {
	if c := r.Header.Get("X-Sync-Code"); c != "" {
		return normalizeCode(c)
	}
	if c := r.URL.Query().Get("code"); c != "" {
		return normalizeCode(c)
	}
	return ""
}

func (s *SyncServer) handlePush(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	if r.Method != http.MethodPost && r.Method != http.MethodPut {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
		return
	}
	code := extractCodeFromRequest(r)
	if !syncCodeRe.MatchString(code) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "同步码格式无效（示例：RV-XXXX-XXXX-XXXX）"})
		return
	}
	gzBytes, rawLen, etag, err := readAndCompressPayload(r)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
		return
	}

	incomingETag := etag
	h := codeHash(code)
	mu := s.slotMutex(h)
	mu.Lock()
	_, metaPath := s.pathsForHash(h)
	if _, err := os.Stat(metaPath); errors.Is(err, os.ErrNotExist) {
		mu.Unlock()
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "该同步码不存在，请检查是否输入有误或先创建新同步码"})
		return
	}
	_, previous, loadErr := s.loadSlot(h)
	if loadErr != nil {
		mu.Unlock()
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "load failed"})
		return
	}
	gzBytes, rawLen, etag, err = mergeSyncSnapshots(previous, gzBytes)
	if err != nil {
		mu.Unlock()
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "merge failed"})
		return
	}
	mergedWithOther := etag != incomingETag
	meta, changed, err := s.writeBundleLocked(h, gzBytes, rawLen, etag)
	mu.Unlock()
	if err != nil {
		s.metrics.RecordEvent("PUSH", h, http.StatusInternalServerError, time.Since(start), 0, 0, clientIP(r), "write failed")
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "保存云端数据失败"})
		return
	}
	clientID := strings.TrimSpace(r.Header.Get("X-Sync-Client"))
	if clientID == "" {
		clientID = strings.TrimSpace(r.URL.Query().Get("client"))
	}
	if changed {
		s.broadcastUpdate(h, sseNotice{
			Rev:       meta.Rev,
			ETag:      meta.ETag,
			UpdatedAt: meta.UpdatedAt,
			ClientID:  clientID,
		})
		s.metrics.RecordEvent("PUSH", h, http.StatusOK, time.Since(start), meta.RawBytes, meta.GzipBytes, clientIP(r), "rev #"+itoa64(meta.Rev))
	} else {
		s.metrics.RecordEvent("PUSH_SKIP", h, http.StatusOK, time.Since(start), 0, 0, clientIP(r), "unchanged #"+itoa64(meta.Rev))
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":        true,
		"rev":       meta.Rev,
		"etag":      meta.ETag,
		"merged":    mergedWithOther,
		"updatedAt": meta.UpdatedAt,
		"rawBytes":  meta.RawBytes,
		"gzipBytes": meta.GzipBytes,
	})
}

func (s *SyncServer) onlineSSEStats() (totalClients int, activeSlots int) {
	s.subMu.Lock()
	defer s.subMu.Unlock()
	for _, m := range s.subs {
		if len(m) > 0 {
			activeSlots++
			totalClients += len(m)
		}
	}
	return
}

func (s *SyncServer) slotOnlineCount(h string) int {
	s.subMu.Lock()
	defer s.subMu.Unlock()
	return len(s.subs[h])
}

func (s *SyncServer) kickSlotSSE(h string) int {
	s.subMu.Lock()
	m := s.subs[h]
	targets := make([]*sseClient, 0, len(m))
	for c := range m {
		targets = append(targets, c)
	}
	delete(s.subs, h)
	s.subMu.Unlock()
	for _, c := range targets {
		select {
		case c.ch <- sseNotice{Kicked: true}:
		default:
		}
	}
	return len(targets)
}

func (s *SyncServer) subscribe(h, clientID, ip string) (*sseClient, func()) {
	c := &sseClient{
		ch:       make(chan sseNotice, 8),
		clientID: clientID,
		ip:       ip,
		joinedAt: time.Now(),
	}
	s.subMu.Lock()
	if s.subs[h] == nil {
		s.subs[h] = make(map[*sseClient]struct{})
	}
	// Evict oldest subscriber if a single slot exceeds cap
	if len(s.subs[h]) >= maxSSEPerSlot {
		var oldest *sseClient
		for cur := range s.subs[h] {
			if oldest == nil || cur.joinedAt.Before(oldest.joinedAt) {
				oldest = cur
			}
		}
		if oldest != nil {
			delete(s.subs[h], oldest)
			select {
			case oldest.ch <- sseNotice{Kicked: true}:
			default:
			}
		}
	}
	s.subs[h][c] = struct{}{}
	total := 0
	for _, m := range s.subs {
		total += len(m)
	}
	s.subMu.Unlock()
	s.metrics.RecordSSEOnline(total)

	return c, func() {
		s.subMu.Lock()
		if m := s.subs[h]; m != nil {
			delete(m, c)
			if len(m) == 0 {
				delete(s.subs, h)
			}
		}
		s.subMu.Unlock()
	}
}

func (s *SyncServer) broadcastUpdate(h string, notice sseNotice) {
	s.subMu.Lock()
	m := s.subs[h]
	targets := make([]*sseClient, 0, len(m))
	for c := range m {
		targets = append(targets, c)
	}
	s.subMu.Unlock()
	if len(targets) > 0 {
		s.metrics.RecordBroadcast()
	}
	for _, c := range targets {
		select {
		case c.ch <- notice:
		default:
		}
	}
}

func (s *SyncServer) handleEvents(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
		return
	}
	code := extractCodeFromRequest(r)
	if !syncCodeRe.MatchString(code) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "同步码格式无效"})
		return
	}
	flusher, ok := w.(http.Flusher)
	if !ok {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "streaming unsupported"})
		return
	}
	h := codeHash(code)
	initMeta, _, err := s.loadSlot(h)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "同步码不存在"})
		return
	}

	rc := http.NewResponseController(w)
	_ = rc.SetWriteDeadline(time.Time{})

	w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache, no-store, must-revalidate")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")
	w.WriteHeader(http.StatusOK)

	initPayload, _ := json.Marshal(sseNotice{
		Rev:       initMeta.Rev,
		ETag:      initMeta.ETag,
		UpdatedAt: initMeta.UpdatedAt,
	})
	_, _ = w.Write([]byte("retry: 3000\nevent: ready\ndata: " + string(initPayload) + "\n\n"))
	flusher.Flush()

	ip := clientIP(r)
	cid := strings.TrimSpace(r.URL.Query().Get("client"))
	c, unsub := s.subscribe(h, cid, ip)
	s.metrics.RecordEvent("SSE_ON", h, http.StatusOK, 0, 0, 0, ip, cid)
	defer func() {
		unsub()
		s.metrics.RecordEvent("SSE_OFF", h, http.StatusOK, 0, 0, 0, ip, cid)
	}()

	ticker := time.NewTicker(25 * time.Second)
	defer ticker.Stop()

	ctx := r.Context()
	for {
		select {
		case <-ctx.Done():
			return
		case notice := <-c.ch:
			if notice.Kicked {
				_, _ = w.Write([]byte("event: kicked\ndata: {}\n\n"))
				flusher.Flush()
				return
			}
			b, _ := json.Marshal(notice)
			if _, err := w.Write([]byte("event: update\ndata: " + string(b) + "\n\n")); err != nil {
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

func (s *SyncServer) handleMeta(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
		return
	}
	code := extractCodeFromRequest(r)
	if !syncCodeRe.MatchString(code) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "同步码格式无效"})
		return
	}
	h := codeHash(code)
	meta, _, err := s.loadSlot(h)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "同步码不存在"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":        true,
		"rev":       meta.Rev,
		"etag":      meta.ETag,
		"updatedAt": meta.UpdatedAt,
		"rawBytes":  meta.RawBytes,
		"gzipBytes": meta.GzipBytes,
	})
}

func (s *SyncServer) handlePull(w http.ResponseWriter, r *http.Request) {
	start := time.Now()
	if r.Method != http.MethodGet {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
		return
	}
	code := extractCodeFromRequest(r)
	if !syncCodeRe.MatchString(code) {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": "同步码格式无效（示例：RV-XXXX-XXXX-XXXX）"})
		return
	}

	h := codeHash(code)
	meta, gzData, err := s.loadSlot(h)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "未找到该同步码对应的云端数据"})
		return
	}

	quotedETag := `"` + meta.ETag + `"`
	w.Header().Set("ETag", quotedETag)
	w.Header().Set("X-Sync-Rev", itoa64(meta.Rev))
	w.Header().Set("X-Sync-Updated", itoa64(meta.UpdatedAt))
	w.Header().Set("X-Sync-Gzip-Bytes", itoa64(int64(meta.GzipBytes)))
	w.Header().Set("X-Sync-Raw-Bytes", itoa64(int64(meta.RawBytes)))

	inm := strings.TrimSpace(r.Header.Get("If-None-Match"))
	if inm == quotedETag || inm == meta.ETag {
		w.WriteHeader(http.StatusNotModified)
		s.metrics.RecordEvent("PULL_304", h, http.StatusNotModified, time.Since(start), meta.RawBytes, 0, clientIP(r), "304 hit #"+itoa64(meta.Rev))
		return
	}

	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if strings.Contains(strings.ToLower(r.Header.Get("Accept-Encoding")), "gzip") {
		w.Header().Set("Content-Encoding", "gzip")
		w.Header().Set("Vary", "Accept-Encoding")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(gzData)
		s.metrics.RecordEvent("PULL", h, http.StatusOK, time.Since(start), meta.RawBytes, len(gzData), clientIP(r), "gzip #"+itoa64(meta.Rev))
		return
	}

	gr, err := gzip.NewReader(bytes.NewReader(gzData))
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "云端数据解压失败"})
		return
	}
	defer gr.Close()
	w.WriteHeader(http.StatusOK)
	n, _ := io.Copy(w, gr)
	s.metrics.RecordEvent("PULL", h, http.StatusOK, time.Since(start), meta.RawBytes, int(n), clientIP(r), "plain #"+itoa64(meta.Rev))
}

func itoa64(n int64) string {
	if n == 0 {
		return "0"
	}
	var buf [24]byte
	i := len(buf)
	neg := n < 0
	if neg {
		n = -n
	}
	for n > 0 {
		i--
		buf[i] = byte('0' + n%10)
		n /= 10
	}
	if neg {
		i--
		buf[i] = '-'
	}
	return string(buf[i:])
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}
