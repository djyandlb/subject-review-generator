package main

import (
	"net"
	"sort"
	"strings"
	"sync"
	"time"
)

const (
	maxRecentEvents = 60
	maxLatSamples   = 200
	maxCacheEntries = 256
)

type HourBucket struct {
	HourKey        int64  `json:"hourKey"` // unix hour (unix / 3600)
	Label          string `json:"label"`
	Push           int64  `json:"push"`
	Pull           int64  `json:"pull"`
	NotModified304 int64  `json:"notModified304"`
	Create         int64  `json:"create"`
	SSEPeak        int    `json:"ssePeak"`
}

type ActivityEvent struct {
	ID         int64  `json:"id"`
	Ts         int64  `json:"ts"`
	Action     string `json:"action"` // CREATE | PUSH | PUSH_SKIP | PULL | PULL_304 | SSE_ON | SSE_OFF | ADMIN_DEL | RATE_LIMIT
	HashPrefix string `json:"hashPrefix"`
	Status     int    `json:"status"`
	DurationMs float64 `json:"durationMs"`
	Bytes      int    `json:"bytes"`
	ClientIP   string `json:"clientIp"`
	Detail     string `json:"detail,omitempty"`
}

type SyncMetrics struct {
	mu              sync.Mutex
	nextEventID     int64
	createCount     int64
	pushCount       int64
	pushSkipped     int64
	pullCount       int64
	pull304Count    int64
	sseConnects     int64
	sseBroadcasts   int64
	rateLimited     int64
	errorCount      int64
	bytesRawServed  int64
	bytesWireServed int64
	cacheHits       int64
	cacheMisses     int64
	peakSSE         int

	hours       map[int64]*HourBucket
	events      []ActivityEvent
	latSamples  []float64
	latCursor   int
	latFull     bool
	adminSubsMu sync.Mutex
	adminSubs   map[chan ActivityEvent]struct{}
}

func NewSyncMetrics() *SyncMetrics {
	return &SyncMetrics{
		hours:     make(map[int64]*HourBucket),
		events:    make([]ActivityEvent, 0, maxRecentEvents),
		latSamples: make([]float64, maxLatSamples),
		adminSubs: make(map[chan ActivityEvent]struct{}),
	}
}

func maskIP(ip string) string {
	ip = strings.TrimSpace(ip)
	if ip == "" {
		return "—"
	}
	parsed := net.ParseIP(ip)
	if parsed == nil {
		if len(ip) > 16 {
			return ip[:16] + "…"
		}
		return ip
	}
	if v4 := parsed.To4(); v4 != nil {
		parts := strings.Split(v4.String(), ".")
		if len(parts) == 4 {
			return parts[0] + "." + parts[1] + ".*.*"
		}
	}
	// IPv6
	parts := strings.Split(parsed.String(), ":")
	if len(parts) >= 3 {
		return parts[0] + ":" + parts[1] + ":*::*"
	}
	return "::*"
}

func (m *SyncMetrics) hourBucketLocked(now time.Time) *HourBucket {
	hk := now.Unix() / 3600
	b, ok := m.hours[hk]
	if !ok {
		b = &HourBucket{
			HourKey: hk,
			Label:   now.Format("15:00"),
		}
		m.hours[hk] = b
		// Prune buckets older than 36h
		cutoff := hk - 36
		for k := range m.hours {
			if k < cutoff {
				delete(m.hours, k)
			}
		}
	}
	return b
}

func (m *SyncMetrics) RecordCacheHit(hit bool) {
	m.mu.Lock()
	if hit {
		m.cacheHits++
	} else {
		m.cacheMisses++
	}
	m.mu.Unlock()
}

func (m *SyncMetrics) RecordSSEOnline(curOnline int) {
	now := time.Now()
	m.mu.Lock()
	if curOnline > m.peakSSE {
		m.peakSSE = curOnline
	}
	hb := m.hourBucketLocked(now)
	if curOnline > hb.SSEPeak {
		hb.SSEPeak = curOnline
	}
	m.mu.Unlock()
}

func (m *SyncMetrics) RecordBroadcast() {
	m.mu.Lock()
	m.sseBroadcasts++
	m.mu.Unlock()
}

func (m *SyncMetrics) RecordEvent(action, hash string, status int, dur time.Duration, rawBytes, wireBytes int, ip, detail string) {
	now := time.Now()
	durMs := float64(dur.Microseconds()) / 1000.0
	prefix := "—"
	if len(hash) >= 10 {
		prefix = hash[:10]
	} else if hash != "" {
		prefix = hash
	}

	m.mu.Lock()
	hb := m.hourBucketLocked(now)
	switch action {
	case "CREATE":
		m.createCount++
		hb.Create++
		m.bytesRawServed += int64(rawBytes)
		m.bytesWireServed += int64(wireBytes)
	case "PUSH":
		m.pushCount++
		hb.Push++
		m.bytesRawServed += int64(rawBytes)
		m.bytesWireServed += int64(wireBytes)
	case "PUSH_SKIP":
		m.pushSkipped++
	case "PULL":
		m.pullCount++
		hb.Pull++
		m.bytesRawServed += int64(rawBytes)
		m.bytesWireServed += int64(wireBytes)
	case "PULL_304":
		m.pull304Count++
		hb.NotModified304++
		m.bytesRawServed += int64(rawBytes) // avoided transmitting rawBytes
	case "SSE_ON":
		m.sseConnects++
	case "RATE_LIMIT":
		m.rateLimited++
	}
	if status >= 500 {
		m.errorCount++
	}
	if dur > 0 && action != "SSE_ON" && action != "SSE_OFF" {
		m.latSamples[m.latCursor] = durMs
		m.latCursor = (m.latCursor + 1) % maxLatSamples
		if m.latCursor == 0 {
			m.latFull = true
		}
	}

	m.nextEventID++
	ev := ActivityEvent{
		ID:         m.nextEventID,
		Ts:         now.UnixMilli(),
		Action:     action,
		HashPrefix: prefix,
		Status:     status,
		DurationMs: float64(int(durMs*100+0.5)) / 100.0,
		Bytes:      wireBytes,
		ClientIP:   maskIP(ip),
		Detail:     detail,
	}
	if len(m.events) >= maxRecentEvents {
		copy(m.events, m.events[1:])
		m.events[len(m.events)-1] = ev
	} else {
		m.events = append(m.events, ev)
	}
	m.mu.Unlock()

	m.broadcastAdminEvent(ev)
}

func (m *SyncMetrics) ClearEvents() {
	m.mu.Lock()
	m.events = m.events[:0]
	m.mu.Unlock()
}

func (m *SyncMetrics) SubscribeAdmin() (chan ActivityEvent, func()) {
	ch := make(chan ActivityEvent, 16)
	m.adminSubsMu.Lock()
	m.adminSubs[ch] = struct{}{}
	m.adminSubsMu.Unlock()
	return ch, func() {
		m.adminSubsMu.Lock()
		delete(m.adminSubs, ch)
		m.adminSubsMu.Unlock()
	}
}

func (m *SyncMetrics) broadcastAdminEvent(ev ActivityEvent) {
	m.adminSubsMu.Lock()
	targets := make([]chan ActivityEvent, 0, len(m.adminSubs))
	for ch := range m.adminSubs {
		targets = append(targets, ch)
	}
	m.adminSubsMu.Unlock()
	for _, ch := range targets {
		select {
		case ch <- ev:
		default:
		}
	}
}

func (m *SyncMetrics) Snapshot(curOnline int) (stats map[string]any, hourly []HourBucket, recent []ActivityEvent) {
	now := time.Now()
	m.mu.Lock()
	defer m.mu.Unlock()

	if curOnline > m.peakSSE {
		m.peakSSE = curOnline
	}
	totalPulls := m.pullCount + m.pull304Count
	hit304Rate := 0.0
	if totalPulls > 0 {
		hit304Rate = float64(m.pull304Count) * 100.0 / float64(totalPulls)
	}
	bwSavedPct := 0.0
	if m.bytesRawServed > 0 && m.bytesRawServed >= m.bytesWireServed {
		bwSavedPct = float64(m.bytesRawServed-m.bytesWireServed) * 100.0 / float64(m.bytesRawServed)
	}
	cacheTotal := m.cacheHits + m.cacheMisses
	cacheHitPct := 0.0
	if cacheTotal > 0 {
		cacheHitPct = float64(m.cacheHits) * 100.0 / float64(cacheTotal)
	}

	// Latency avg & p95
	nLat := m.latCursor
	if m.latFull {
		nLat = maxLatSamples
	}
	avgMs, p95Ms := 0.0, 0.0
	if nLat > 0 {
		cp := make([]float64, nLat)
		copy(cp, m.latSamples[:nLat])
		sum := 0.0
		for _, v := range cp {
			sum += v
		}
		avgMs = sum / float64(nLat)
		sort.Float64s(cp)
		p95Idx := int(float64(nLat-1) * 0.95)
		p95Ms = cp[p95Idx]
	}

	stats = map[string]any{
		"createCount":     m.createCount,
		"pushCount":       m.pushCount,
		"pushSkipped":     m.pushSkipped,
		"pullCount":       m.pullCount,
		"pull304Count":    m.pull304Count,
		"totalRequests":   m.createCount + m.pushCount + m.pushSkipped + m.pullCount + m.pull304Count,
		"hit304Pct":       float64(int(hit304Rate*10+0.5)) / 10.0,
		"bytesRawServed":  m.bytesRawServed,
		"bytesWireServed": m.bytesWireServed,
		"bwSavedPct":      float64(int(bwSavedPct*10+0.5)) / 10.0,
		"sseConnects":     m.sseConnects,
		"sseBroadcasts":   m.sseBroadcasts,
		"peakSSE":         m.peakSSE,
		"rateLimited":     m.rateLimited,
		"errorCount":      m.errorCount,
		"avgMs":           float64(int(avgMs*100+0.5)) / 100.0,
		"p95Ms":           float64(int(p95Ms*100+0.5)) / 100.0,
		"cacheHits":       m.cacheHits,
		"cacheMisses":     m.cacheMisses,
		"cacheHitPct":     float64(int(cacheHitPct*10+0.5)) / 10.0,
	}

	// Build contiguous 24-hour window ending at current hour
	curHK := now.Unix() / 3600
	hourly = make([]HourBucket, 0, 24)
	for i := 23; i >= 0; i-- {
		hk := curHK - int64(i)
		if b, ok := m.hours[hk]; ok {
			hourly = append(hourly, *b)
		} else {
			hourly = append(hourly, HourBucket{
				HourKey: hk,
				Label:   time.Unix(hk*3600, 0).Format("15:00"),
			})
		}
	}

	// Recent events newest-first
	recent = make([]ActivityEvent, 0, len(m.events))
	for i := len(m.events) - 1; i >= 0; i-- {
		recent = append(recent, m.events[i])
	}
	return stats, hourly, recent
}

// cachedSlot holds hot pre-compressed gzip bytes & metadata in memory for zero-disk-IO fast-path pulls.
type cachedSlot struct {
	meta   SyncMeta
	gzData []byte
	lastAt time.Time
}

type SlotCache struct {
	mu    sync.RWMutex
	items map[string]*cachedSlot
}

func NewSlotCache() *SlotCache {
	return &SlotCache{items: make(map[string]*cachedSlot)}
}

func (c *SlotCache) Get(h string) (SyncMeta, []byte, bool) {
	c.mu.RLock()
	it, ok := c.items[h]
	c.mu.RUnlock()
	if !ok {
		return SyncMeta{}, nil, false
	}
	return it.meta, it.gzData, true
}

func (c *SlotCache) Put(h string, meta SyncMeta, gzData []byte) {
	cp := make([]byte, len(gzData))
	copy(cp, gzData)
	c.mu.Lock()
	if len(c.items) >= maxCacheEntries {
		// Evict oldest entry
		var oldKey string
		var oldTime time.Time
		for k, v := range c.items {
			if oldKey == "" || v.lastAt.Before(oldTime) {
				oldKey, oldTime = k, v.lastAt
			}
		}
		if oldKey != "" {
			delete(c.items, oldKey)
		}
	}
	c.items[h] = &cachedSlot{meta: meta, gzData: cp, lastAt: time.Now()}
	c.mu.Unlock()
}

func (c *SlotCache) Delete(h string) {
	c.mu.Lock()
	delete(c.items, h)
	c.mu.Unlock()
}

func (c *SlotCache) Clear() {
	c.mu.Lock()
	c.items = make(map[string]*cachedSlot)
	c.mu.Unlock()
}

func (c *SlotCache) Len() int {
	c.mu.RLock()
	n := len(c.items)
	c.mu.RUnlock()
	return n
}
