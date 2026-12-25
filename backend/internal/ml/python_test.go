package ml_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"lastbite/internal/config"
	"lastbite/internal/ml"
	"lastbite/internal/storage"
	"math"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestML24PythonParityAndStoredImages(t *testing.T) {
	address := os.Getenv("LASTBITE_ML_TEST_ADDRESS")
	if address == "" {
		t.Skip("explicit private Python test service required")
	}
	client, e := ml.NewHTTPClient(address, os.Getenv("LASTBITE_ML_TEST_TOKEN"), 15*time.Second)
	if e != nil {
		t.Fatal(e)
	}
	root := os.Getenv("ML_MODEL_PACKAGE")
	raw, e := os.ReadFile(filepath.Join(root, "fixtures.json"))
	if e != nil {
		t.Fatal(e)
	}
	var cases []struct {
		Name, Label string
		P           float64 `json:"p_rotten"`
	}
	if json.Unmarshal(raw, &cases) != nil || len(cases) != 3 {
		t.Fatal("reference fixtures")
	}
	disk := storage.NewDisk(config.MarketConfig{MediaRoot: t.TempDir(), MaxImageBytes: 8 << 20, MaxImagePixels: 16000000, MaxImageSide: 1600, ThumbnailSide: 400})
	for _, c := range cases {
		t.Run(c.Name, func(t *testing.T) {
			raw, e := os.ReadFile(filepath.Join(root, c.Name))
			if e != nil {
				t.Fatal(e)
			}
			original, e := client.Predict(context.Background(), ml.Request{Image: raw})
			if e != nil {
				t.Fatal(e)
			}
			if original.Label != c.Label || math.Abs(original.PRotten-c.P) > .0001 || original.ModelID != ml.ModelID || original.Notice != ml.Notice {
				t.Fatal("model parity")
			}
			asset, e := disk.Store(context.Background(), bytes.NewReader(raw))
			if e != nil {
				t.Fatal(e)
			}
			path, e := disk.Open(asset.StorageKey)
			if e != nil {
				t.Fatal(e)
			}
			stored, e := os.ReadFile(path)
			if e != nil {
				t.Fatal(e)
			}
			prediction, e := client.Predict(context.Background(), ml.Request{Image: stored})
			if e != nil {
				t.Fatal(e)
			}
			t.Logf("original_p=%.17g stored_p=%.17g absolute_delta=%.17g original_label=%s stored_label=%s", original.PRotten, prediction.PRotten, math.Abs(original.PRotten-prediction.PRotten), original.Label, prediction.Label)
		})
	}
	if produce := os.Getenv("LASTBITE_ML_TEST_PRODUCE"); produce != "" {
		raw, e := os.ReadFile(produce)
		if e != nil {
			t.Fatal(e)
		}
		original, e := client.Predict(context.Background(), ml.Request{Image: raw})
		if e != nil {
			t.Fatal(e)
		}
		asset, e := disk.Store(context.Background(), bytes.NewReader(raw))
		if e != nil {
			t.Fatal(e)
		}
		path, e := disk.Open(asset.StorageKey)
		if e != nil {
			t.Fatal(e)
		}
		stored, e := os.ReadFile(path)
		if e != nil {
			t.Fatal(e)
		}
		prediction, e := client.Predict(context.Background(), ml.Request{Image: stored})
		if e != nil {
			t.Fatal(e)
		}
		t.Logf("controlled banana original_p=%.17g stored_p=%.17g delta=%.17g original_label=%s stored_label=%s", original.PRotten, prediction.PRotten, math.Abs(original.PRotten-prediction.PRotten), original.Label, prediction.Label)
	}
	f, e := os.Open(filepath.Join(root, "orientation.jpg"))
	if e != nil {
		t.Fatal(e)
	}
	defer f.Close()
	raw, _ = io.ReadAll(f)
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, e = client.Predict(ctx, ml.Request{Image: raw}); e == nil {
		t.Fatal("cancelled context accepted")
	}
}
