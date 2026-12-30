package main

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const (
	adminCookieName     = "rv_sync_admin_sid"
	adminSaltBytes      = 16
	adminSessionBytes   = 32
	adminHashIterations = 100000
	adminSessionTTL     = 7 * 24 * time.Hour
	maxAdminSessions    = 64
	minPasswordLen      = 8
	maxPasswordLen      = 128
	maxLoginFailures    = 12
	loginFailureWindow  = 10 * time.Minute
)

type loginRateEntry struct {
	failures int
	resetAt  time.Time
}

type AdminAuth struct {
	passwordFile string
	mu           sync.Mutex
	sessions     map[string]time.Time
	rate         map[string]loginRateEntry
}

func NewAdminAuth(passwordFile string) *AdminAuth {
	return &AdminAuth{
		passwordFile: passwordFile,
		sessions:     make(map[string]time.Time),
		rate:         make(map[string]loginRateEntry),
	}
}

func (a *AdminAuth) IsInitialized() bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	_, _, ok := a.readHashLocked()
	return ok
}

func (a *AdminAuth) SetupPassword(password string) (int, string) {
	if len(password) < minPasswordLen || len(password) > maxPasswordLen {
		return http.StatusBadRequest, "密码长度须在 8 至 128 位之间"
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	if _, err := os.Stat(a.passwordFile); err == nil {
		return http.StatusConflict, "管理员密码已设置，请直接登录"
	}
	record, err := buildPasswordRecord(password)
	if err != nil {
		return http.StatusInternalServerError, "无法生成随机盐"
	}
	if err := os.MkdirAll(filepath.Dir(a.passwordFile), 0700); err != nil {
		return http.StatusInternalServerError, "存储目录创建失败"
	}
	f, err := os.OpenFile(a.passwordFile, os.O_WRONLY|os.O_CREATE|os.O_EXCL, 0600)
	if err != nil {
		if errors.Is(err, os.ErrExist) {
			return http.StatusConflict, "管理员密码已设置，请直接登录"
		}
		return http.StatusInternalServerError, "无法写入密码文件"
	}
	if _, err := f.WriteString(record); err != nil {
		_ = f.Close()
		_ = os.Remove(a.passwordFile)
		return http.StatusInternalServerError, "写入密码文件失败"
	}
	_ = f.Sync()
	_ = f.Close()
	_ = os.Chmod(a.passwordFile, 0600)
	return http.StatusOK, ""
}

func (a *AdminAuth) ChangePassword(currentPassword, newPassword, keepSession string) (int, string) {
	if len(newPassword) < minPasswordLen || len(newPassword) > maxPasswordLen {
		return http.StatusBadRequest, "新密码长度须在 8 至 128 位之间"
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	salt, expectedHash, ok := a.readHashLocked()
	if !ok {
		return http.StatusConflict, "尚未初始化密码"
	}
	actual := derivePasswordHash(salt, currentPassword)
	if subtle.ConstantTimeCompare(actual, expectedHash) != 1 {
		return http.StatusUnauthorized, "当前密码不正确"
	}
	record, err := buildPasswordRecord(newPassword)
	if err != nil {
		return http.StatusInternalServerError, "无法生成随机盐"
	}
	tmpPath := a.passwordFile + ".tmp"
	if err := os.WriteFile(tmpPath, []byte(record), 0600); err != nil {
		return http.StatusInternalServerError, "写入临时文件失败"
	}
	_ = os.Chmod(tmpPath, 0600)
	if err := os.Rename(tmpPath, a.passwordFile); err != nil {
		_ = os.Remove(tmpPath)
		return http.StatusInternalServerError, "更新密码文件失败"
	}
	for sid := range a.sessions {
		if sid != keepSession {
			delete(a.sessions, sid)
		}
	}
	return http.StatusOK, ""
}

func (a *AdminAuth) VerifyPassword(clientKey, password string) (bool, bool) {
	now := time.Now()
	a.mu.Lock()
	defer a.mu.Unlock()
	if entry, exists := a.rate[clientKey]; exists {
		if now.Before(entry.resetAt) && entry.failures >= maxLoginFailures {
			return false, true
		}
		if now.After(entry.resetAt) {
			delete(a.rate, clientKey)
		}
	}
	if password == "" || len(password) > 512 {
		a.recordFailureLocked(clientKey, now)
		return false, false
	}
	salt, expectedHash, ok := a.readHashLocked()
	if !ok {
		return false, false
	}
	actual := derivePasswordHash(salt, password)
	if subtle.ConstantTimeCompare(actual, expectedHash) == 1 {
		delete(a.rate, clientKey)
		return true, false
	}
	a.recordFailureLocked(clientKey, now)
	return false, false
}

func (a *AdminAuth) recordFailureLocked(clientKey string, now time.Time) {
	if len(a.rate) > 1024 {
		for k, v := range a.rate {
			if now.After(v.resetAt) {
				delete(a.rate, k)
			}
		}
	}
	entry := a.rate[clientKey]
	if entry.resetAt.IsZero() || now.After(entry.resetAt) {
		entry = loginRateEntry{failures: 1, resetAt: now.Add(loginFailureWindow)}
	} else {
		entry.failures++
	}
	a.rate[clientKey] = entry
}

func (a *AdminAuth) CreateSession() (string, error) {
	raw := make([]byte, adminSessionBytes)
	if _, err := rand.Read(raw); err != nil {
		return "", err
	}
	sid := hex.EncodeToString(raw)
	now := time.Now()
	a.mu.Lock()
	defer a.mu.Unlock()
	for k, exp := range a.sessions {
		if now.After(exp) {
			delete(a.sessions, k)
		}
	}
	if len(a.sessions) >= maxAdminSessions {
		var oldestKey string
		var oldestExp time.Time
		for k, exp := range a.sessions {
			if oldestKey == "" || exp.Before(oldestExp) {
				oldestKey, oldestExp = k, exp
			}
		}
		if oldestKey != "" {
			delete(a.sessions, oldestKey)
		}
	}
	a.sessions[sid] = now.Add(adminSessionTTL)
	return sid, nil
}

func (a *AdminAuth) ValidateSession(sid string) bool {
	if len(sid) != adminSessionBytes*2 {
		return false
	}
	now := time.Now()
	a.mu.Lock()
	defer a.mu.Unlock()
	exp, ok := a.sessions[sid]
	if !ok {
		return false
	}
	if now.After(exp) {
		delete(a.sessions, sid)
		return false
	}
	return true
}

func (a *AdminAuth) DeleteSession(sid string) {
	if sid == "" {
		return
	}
	a.mu.Lock()
	delete(a.sessions, sid)
	a.mu.Unlock()
}

func (a *AdminAuth) CleanupExpired() {
	now := time.Now()
	a.mu.Lock()
	for k, exp := range a.sessions {
		if now.After(exp) {
			delete(a.sessions, k)
		}
	}
	for k, v := range a.rate {
		if now.After(v.resetAt) {
			delete(a.rate, k)
		}
	}
	a.mu.Unlock()
}

func (a *AdminAuth) ActiveSessionCount() int {
	now := time.Now()
	a.mu.Lock()
	defer a.mu.Unlock()
	n := 0
	for _, exp := range a.sessions {
		if now.Before(exp) {
			n++
		}
	}
	return n
}

func (a *AdminAuth) readHashLocked() ([]byte, []byte, bool) {
	raw, err := os.ReadFile(a.passwordFile)
	if err != nil {
		return nil, nil, false
	}
	parts := strings.Split(strings.TrimSpace(string(raw)), ":")
	if len(parts) != 2 {
		return nil, nil, false
	}
	salt, err1 := hex.DecodeString(parts[0])
	digest, err2 := hex.DecodeString(parts[1])
	if err1 != nil || err2 != nil || len(salt) != adminSaltBytes || len(digest) != sha256.Size {
		return nil, nil, false
	}
	return salt, digest, true
}

func buildPasswordRecord(password string) (string, error) {
	salt := make([]byte, adminSaltBytes)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	digest := derivePasswordHash(salt, password)
	return hex.EncodeToString(salt) + ":" + hex.EncodeToString(digest) + "\n", nil
}

func derivePasswordHash(salt []byte, password string) []byte {
	pwdBytes := []byte(password)
	h := sha256.New()
	h.Write(salt)
	h.Write([]byte{':'})
	h.Write(pwdBytes)
	sum := h.Sum(nil)
	for i := 1; i < adminHashIterations; i++ {
		h.Reset()
		h.Write(sum)
		h.Write(salt)
		h.Write(pwdBytes)
		sum = h.Sum(sum[:0])
	}
	out := make([]byte, len(sum))
	copy(out, sum)
	return out
}

func isHTTPSRequest(r *http.Request) bool {
	if r.TLS != nil {
		return true
	}
	return strings.EqualFold(strings.TrimSpace(r.Header.Get("X-Forwarded-Proto")), "https")
}
