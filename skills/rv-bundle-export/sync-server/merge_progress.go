package main

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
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
	if n, ok := v.(float64); ok {
		return n
	}
	return 0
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
	oldPageTime, newPageTime := syncTime(a["rv-last-page-ts"]), syncTime(b["rv-last-page-ts"])
	for key, value := range b {
		if key == "rv_key_ts" {
			continue
		}
		before, exists := a[key]
		if strings.HasPrefix(key, "rvpos:") || strings.HasPrefix(key, "rvposd:") {
			field := "views"
			if strings.HasPrefix(key, "rvposd:") {
				field = "cards"
			}
			oldPos, newPos := syncMap(before), syncMap(value)
			if len(syncMap(newPos[field])) > 0 {
				entries := syncMap(oldPos[field])
				for id, item := range syncMap(newPos[field]) {
					if _, ok := entries[id]; !ok || syncTime(syncMap(item)["t"]) >= syncTime(syncMap(entries[id])["t"]) {
						entries[id] = item
					}
				}
				if syncTime(newPos["t"]) >= syncTime(oldPos["t"]) {
					oldPos = newPos
				}
				oldPos[field] = entries
				a[key] = oldPos
				continue
			}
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
	w, _ := gzip.NewWriterLevel(&buf, gzip.BestCompression)
	if _, err = w.Write(raw); err != nil {
		return nil, 0, "", err
	}
	if err = w.Close(); err != nil {
		return nil, 0, "", err
	}
	hash := sha256.Sum256(raw)
	return buf.Bytes(), len(raw), hex.EncodeToString(hash[:8]), nil
}
