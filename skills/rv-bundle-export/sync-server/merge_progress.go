package main

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"sort"
	"strconv"
	"strings"
)

func decodeSyncSnapshot(gz []byte) (map[string]any, error) {
	r, err := gzip.NewReader(bytes.NewReader(gz))
	if err != nil {
		return nil, err
	}
	defer r.Close()
	raw, err := io.ReadAll(io.LimitReader(r, maxRawPayloadBytes+1))
	if err != nil || len(raw) > maxRawPayloadBytes {
		return nil, fmt.Errorf("invalid snapshot size")
	}
	var doc map[string]any
	if err = json.Unmarshal(raw, &doc); err != nil {
		return nil, err
	}
	if _, ok := doc["data"].(map[string]any); !ok {
		return nil, fmt.Errorf("invalid snapshot data")
	}
	return doc, nil
}

func syncMap(v any) map[string]any {
	if m, ok := v.(map[string]any); ok {
		return m
	}
	return map[string]any{}
}

func syncTime(v any) float64 {
	switch x := v.(type) {
	case float64:
		return x
	case int64:
		return float64(x)
	case int:
		return float64(x)
	case json.Number:
		if f, err := x.Float64(); err == nil {
			return f
		}
	case string:
		if f, err := strconv.ParseFloat(strings.TrimSpace(x), 64); err == nil {
			return f
		}
	}
	return 0
}

func normalizePosEntries(obj map[string]any, field string) map[string]any {
	out := map[string]any{}
	if len(obj) == 0 {
		return out
	}
	if m, ok := obj[field].(map[string]any); ok {
		for k, v := range m {
			out[k] = v
		}
		return out
	}
	// 兼容 v1 单槽位格式
	if field == "views" {
		if vk, ok := obj["vk"].(string); ok && vk != "" {
			out[vk] = map[string]any{
				"m": syncTime(obj["m"]),
				"w": syncTime(obj["w"]),
				"t": syncTime(obj["t"]),
			}
		}
	} else if field == "cards" {
		if id, ok := obj["id"].(string); ok && id != "" {
			out[id] = map[string]any{
				"top": syncTime(obj["top"]),
				"t":   syncTime(obj["t"]),
			}
		}
	}
	return out
}

func trimPosEntries(entries map[string]any, maxKeep int) map[string]any {
	if len(entries) <= maxKeep {
		return entries
	}
	type pair struct {
		k string
		t float64
	}
	list := make([]pair, 0, len(entries))
	for k, v := range entries {
		list = append(list, pair{k: k, t: syncTime(syncMap(v)["t"])})
	}
	sort.Slice(list, func(i, j int) bool {
		if list[i].t != list[j].t {
			return list[i].t > list[j].t
		}
		return list[i].k < list[j].k
	})
	trimmed := make(map[string]any, maxKeep)
	for i := 0; i < maxKeep; i++ {
		trimmed[list[i].k] = entries[list[i].k]
	}
	return trimmed
}

func mergeSyncSnapshots(previous, incoming []byte) ([]byte, int, string, error) {
	old, err := decodeSyncSnapshot(previous)
	if err != nil {
		return nil, 0, "", err
	}
	next, err := decodeSyncSnapshot(incoming)
	if err != nil {
		return nil, 0, "", err
	}
	a, b := syncMap(old["data"]), syncMap(next["data"])
	at, bt := syncMap(a["rv_key_ts"]), syncMap(b["rv_key_ts"])
	oldPageTime := syncTime(a["rv-last-page-ts"])
	if oldPageTime == 0 {
		oldPageTime = syncTime(at["rv-last-page"])
	}
	newPageTime := syncTime(b["rv-last-page-ts"])
	if newPageTime == 0 {
		newPageTime = syncTime(bt["rv-last-page"])
	}
	for key, value := range b {
		if key == "rv_key_ts" {
			continue
		}
		before, exists := a[key]
		if strings.HasPrefix(key, "rvpos:") || strings.HasPrefix(key, "rvposd:") {
			field := "views"
			maxKeep := 80
			if strings.HasPrefix(key, "rvposd:") {
				field = "cards"
				maxKeep = 120
			}
			oldPos, newPos := syncMap(before), syncMap(value)
			entries := normalizePosEntries(oldPos, field)
			incEntries := normalizePosEntries(newPos, field)
			for id, item := range incEntries {
				if _, ok := entries[id]; !ok || syncTime(syncMap(item)["t"]) >= syncTime(syncMap(entries[id])["t"]) {
					entries[id] = item
				}
			}
			entries = trimPosEntries(entries, maxKeep)
			mergedT := syncTime(oldPos["t"])
			if nt := syncTime(newPos["t"]); nt > mergedT {
				mergedT = nt
			}
			outPos := map[string]any{
				"v": 2,
				"t": mergedT,
			}
			outPos[field] = entries
			a[key] = outPos
			continue
		}
		oldTime, newTime := syncTime(at[key]), syncTime(bt[key])
		if strings.HasSuffix(key, "_progress") {
			if t := syncTime(syncMap(before)["updatedAt"]); t > 0 {
				oldTime = t
			}
			if t := syncTime(syncMap(value)["updatedAt"]); t > 0 {
				newTime = t
			}
		}
		if key == "rv-last-page" || key == "rv-last-page-ts" {
			oldTime, newTime = oldPageTime, newPageTime
		}
		if !exists || newTime >= oldTime {
			a[key] = value
		}
	}
	for key, value := range bt {
		if syncTime(value) >= syncTime(at[key]) {
			at[key] = value
		}
	}
	a["rv_key_ts"] = at
	raw, err := json.Marshal(old)
	if err != nil {
		return nil, 0, "", err
	}
	if len(raw) > maxRawPayloadBytes {
		return nil, 0, "", fmt.Errorf("merged snapshot too large")
	}
	var buf bytes.Buffer
	w, _ := gzip.NewWriterLevel(&buf, gzip.DefaultCompression)
	if _, err = w.Write(raw); err != nil {
		return nil, 0, "", err
	}
	if err = w.Close(); err != nil {
		return nil, 0, "", err
	}
	hash := sha256.Sum256(raw)
	return buf.Bytes(), len(raw), hex.EncodeToString(hash[:8]), nil
}
