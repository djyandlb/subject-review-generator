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
	maxRawPayloadBytes  = 1024 * 1024 // 1 MB uncompressed cap
	maxWirePayloadBytes = 512 * 1024  // 512 KB compressed cap
	codeAlphabet        = "23456789ABCDEFGHJKMNPQRSTUVWXYZ" // 31 unambiguous chars (~59.4 bits entropy for 12 chars)
	rateLimitPerMin     = 120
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
}

type SyncServer struct {
	dataDir string
	auth    *AdminAuth
	mu      sync.Mutex // guards metadata & per-code atomic updates
	rateMu  sync.Mutex
	rates   map[string]rateBucket
	subMu   sync.Mutex
	subs    map[string]map[chan sseNotice]struct{}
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
		rates:   make(map[string]rateBucket),
		subs:    make(map[string]map[chan sseNotice]struct{}),
	}

	srv := &http.Server{
		Addr:              listenAddr,
		Handler:           ss,
		ReadHeaderTimeout: 8 * time.Second,
		ReadTimeout:       20 * time.Second,
		WriteTimeout:      20 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	log.Printf("review-sync listening on %s (dataDir=%s)", listenAddr, dataDir)
	if err := srv.ListenAndServe(); err != nil {
		log.Fatalf("server stopped: %v", err)
	}
}

func (s *SyncServer) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Referrer-Policy", "no-referrer")

	// Support optional CORS for local file/dev testing if Origin is present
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

	path := r.URL.Path
	path = strings.TrimPrefix(path, "/api/sync")
	if path == "" {
		path = "/"
	}

	if path == "/healthz" {
		writeJSON(w, http.StatusOK, map[string]any{"status": "ok"})
		return
	}

	if !s.allowRate(clientIP(r)) {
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

// readAndCompressPayload reads either gzip-encoded or plain JSON body, validates JSON, and returns canonical gzip bytes + raw length + etag.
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

	// Re-compress with gzip best-compression for minimal disk & bandwidth footprint
	var out bytes.Buffer
	gw, _ := gzip.NewWriterLevel(&out, gzip.BestCompression)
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
	if rawMeta, err := os.ReadFile(metaPath); err == nil {
		_ = json.Unmarshal(rawMeta, &prev)
	}

	// Skip redundant disk write when content is byte-identical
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
	return meta, true, nil
}

func (s *SyncServer) handleCreate(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		writeJSON(w, http.StatusMethodNotAllowed, map[string]any{"error": "method not allowed"})
		return
	}
	gzBytes, rawLen, etag, err := readAndCompressPayload(r)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]any{"error": err.Error()})
		return
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	var code, h string
	for tries := 0; tries < 8; tries++ {
		c, gerr := generateSyncCode()
		if gerr != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "无法生成同步码"})
			return
		}
		ch := codeHash(c)
		_, metaPath := s.pathsForHash(ch)
		if _, err := os.Stat(metaPath); errors.Is(err, os.ErrNotExist) {
			code, h = c, ch
			break
		}
	}
	if code == "" {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "同步码分配冲突，请重试"})
		return
	}

	meta, _, err := s.writeBundleLocked(h, gzBytes, rawLen, etag)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "写入云端存储失败"})
		return
	}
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

	h := codeHash(code)
	s.mu.Lock()
	defer s.mu.Unlock()
	_, metaPath := s.pathsForHash(h)
	if _, err := os.Stat(metaPath); errors.Is(err, os.ErrNotExist) {
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "该同步码不存在，请检查是否输入有误或先创建新同步码"})
		return
	}

	meta, changed, err := s.writeBundleLocked(h, gzBytes, rawLen, etag)
	if err != nil {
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

func (s *SyncServer) subscribe(h string) (chan sseNotice, func()) {
	ch := make(chan sseNotice, 8)
	s.subMu.Lock()
	if s.subs[h] == nil {
		s.subs[h] = make(map[chan sseNotice]struct{})
	}
	s.subs[h][ch] = struct{}{}
	s.subMu.Unlock()
	return ch, func() {
		s.subMu.Lock()
		if m := s.subs[h]; m != nil {
			delete(m, ch)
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
	targets := make([]chan sseNotice, 0, len(m))
	for ch := range m {
		targets = append(targets, ch)
	}
	s.subMu.Unlock()
	for _, ch := range targets {
		select {
		case ch <- notice:
		default:
			// Slow subscriber: drop oldest or skip; next push/heartbeat will catch up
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
	_, metaPath := s.pathsForHash(h)
	rawMeta, err := os.ReadFile(metaPath)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "同步码不存在"})
		return
	}
	var initMeta SyncMeta
	_ = json.Unmarshal(rawMeta, &initMeta)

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

	ch, unsub := s.subscribe(h)
	defer unsub()

	ticker := time.NewTicker(25 * time.Second)
	defer ticker.Stop()

	ctx := r.Context()
	for {
		select {
		case <-ctx.Done():
			return
		case notice := <-ch:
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
	_, metaPath := s.pathsForHash(h)
	rawMeta, err := os.ReadFile(metaPath)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "同步码不存在"})
		return
	}
	var meta SyncMeta
	if json.Unmarshal(rawMeta, &meta) != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "元数据损坏"})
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
	gzPath, metaPath := s.pathsForHash(h)
	rawMeta, err := os.ReadFile(metaPath)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "未找到该同步码对应的云端数据"})
		return
	}
	var meta SyncMeta
	if json.Unmarshal(rawMeta, &meta) != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "云端元数据异常"})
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
		return
	}

	gzData, err := os.ReadFile(gzPath)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"error": "云端数据文件缺失"})
		return
	}

	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	if strings.Contains(strings.ToLower(r.Header.Get("Accept-Encoding")), "gzip") {
		// Zero-decompress fast path: stream pre-compressed gzip bytes straight from disk!
		w.Header().Set("Content-Encoding", "gzip")
		w.Header().Set("Vary", "Accept-Encoding")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(gzData)
		return
	}

	gr, err := gzip.NewReader(bytes.NewReader(gzData))
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]any{"error": "云端数据解压失败"})
		return
	}
	defer gr.Close()
	w.WriteHeader(http.StatusOK)
	_, _ = io.Copy(w, gr)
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
