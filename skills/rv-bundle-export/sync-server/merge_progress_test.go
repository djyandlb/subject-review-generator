package main

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"fmt"
	"testing"
)

func mustGzipJSON(t *testing.T, v any) []byte {
	t.Helper()
	raw, err := json.Marshal(v)
	if err != nil {
		t.Fatalf("marshal failed: %v", err)
	}
	var buf bytes.Buffer
	gw := gzip.NewWriter(&buf)
	if _, err := gw.Write(raw); err != nil {
		t.Fatalf("gzip write failed: %v", err)
	}
	if err := gw.Close(); err != nil {
		t.Fatalf("gzip close failed: %v", err)
	}
	return buf.Bytes()
}

func TestMergeSyncSnapshots_EmptyIncomingPosDoesNotWipeCloud(t *testing.T) {
	prev := mustGzipJSON(t, map[string]any{
		"v": 1,
		"data": map[string]any{
			"rvpos:/data/gene/index.html": map[string]any{
				"v": 2,
				"t": 1000,
				"views": map[string]any{
					"k:ch01|||0|": map[string]any{"m": 420, "w": 0, "t": 1000},
				},
			},
			"rv_key_ts": map[string]any{
				"rvpos:/data/gene/index.html": 1000,
			},
		},
	})
	// A fresh device uploads an empty views map with a newer timestamp.
	inc := mustGzipJSON(t, map[string]any{
		"v": 1,
		"data": map[string]any{
			"rvpos:/data/gene/index.html": map[string]any{
				"v":     2,
				"t":     2000,
				"views": map[string]any{},
			},
			"rv_key_ts": map[string]any{
				"rvpos:/data/gene/index.html": 2000,
			},
		},
	})
	mergedGz, _, _, err := mergeSyncSnapshots(prev, inc)
	if err != nil {
		t.Fatalf("merge failed: %v", err)
	}
	doc, err := decodeSyncSnapshot(mergedGz)
	if err != nil {
		t.Fatalf("decode failed: %v", err)
	}
	pos := syncMap(syncMap(doc["data"])["rvpos:/data/gene/index.html"])
	views := syncMap(pos["views"])
	if len(views) != 1 || syncTime(syncMap(views["k:ch01|||0|"])["m"]) != 420 {
		t.Fatalf("expected cloud view preserved, got: %#v", pos)
	}
}

func TestMergeSyncSnapshots_StringLastPageTimestamp(t *testing.T) {
	prev := mustGzipJSON(t, map[string]any{
		"v": 1,
		"data": map[string]any{
			"rv-last-page":    "/data/newer/index.html",
			"rv-last-page-ts": "2000000",
		},
	})
	inc := mustGzipJSON(t, map[string]any{
		"v": 1,
		"data": map[string]any{
			"rv-last-page":    "/data/older/index.html",
			"rv-last-page-ts": "1000000",
		},
	})
	mergedGz, _, _, err := mergeSyncSnapshots(prev, inc)
	if err != nil {
		t.Fatalf("merge failed: %v", err)
	}
	doc, err := decodeSyncSnapshot(mergedGz)
	if err != nil {
		t.Fatalf("decode failed: %v", err)
	}
	data := syncMap(doc["data"])
	if data["rv-last-page"] != "/data/newer/index.html" {
		t.Fatalf("older string timestamp overwrote newer page: %#v", data)
	}
}

func TestMergeSyncSnapshots_TrimViewsLRU(t *testing.T) {
	views := map[string]any{}
	for i := 0; i < 95; i++ {
		views[fmt.Sprintf("k:ch%02d", i)] = map[string]any{"m": i * 10, "t": float64(1000 + i)}
	}
	prev := mustGzipJSON(t, map[string]any{
		"v": 1,
		"data": map[string]any{
			"rvpos:/data/x/index.html": map[string]any{"v": 2, "t": 2000, "views": views},
		},
	})
	inc := mustGzipJSON(t, map[string]any{
		"v": 1,
		"data": map[string]any{
			"rvpos:/data/x/index.html": map[string]any{
				"v": 2, "t": 2100,
				"views": map[string]any{"k:newest": map[string]any{"m": 999, "t": 5000}},
			},
		},
	})
	mergedGz, _, _, err := mergeSyncSnapshots(prev, inc)
	if err != nil {
		t.Fatalf("merge failed: %v", err)
	}
	doc, _ := decodeSyncSnapshot(mergedGz)
	gotViews := syncMap(syncMap(syncMap(doc["data"])["rvpos:/data/x/index.html"])["views"])
	if len(gotViews) != 80 {
		t.Fatalf("expected 80 trimmed views, got %d", len(gotViews))
	}
	if _, ok := gotViews["k:newest"]; !ok {
		t.Fatalf("newest view missing after trim")
	}
	if _, ok := gotViews["k:ch00"]; ok {
		t.Fatalf("oldest view should have been evicted")
	}
}
