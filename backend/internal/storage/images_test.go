package storage

import (
	"bytes"
	"context"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"lastbite/internal/config"
	"os"
	"testing"
)

func TestProcessedImages(t *testing.T) {
	c := config.MarketConfig{MediaRoot: t.TempDir(), MaxImageBytes: 5 << 20, MaxImagePixels: 24000000, MaxImageSide: 1600, ThumbnailSide: 400}
	d := NewDisk(c)
	img := image.NewRGBA(image.Rect(0, 0, 1800, 1000))
	img.Set(0, 0, color.White)
	for _, format := range []string{"jpeg", "png"} {
		t.Run(format, func(t *testing.T) {
			var raw bytes.Buffer
			if format == "jpeg" {
				jpeg.Encode(&raw, img, nil)
			} else {
				png.Encode(&raw, img)
			}
			body := raw.Bytes()
			if format == "jpeg" {
				metadata := []byte("Exif\x00\x00GPS-test-private")
				segment := append([]byte{0xff, 0xe1, 0, byte(len(metadata) + 2)}, metadata...)
				body = append(append(append([]byte{}, body[:2]...), segment...), body[2:]...)
			}
			a, e := d.Store(context.Background(), bytes.NewReader(body))
			if e != nil {
				t.Fatal(e)
			}
			if a.Width > 1600 || a.Height > 1600 || a.StorageKey == a.ThumbnailKey {
				t.Fatal("resize or thumbnail invalid")
			}
			path, e := d.Open(a.StorageKey)
			if e != nil {
				t.Fatal(e)
			}
			clean, _ := os.ReadFile(path)
			if bytes.Contains(clean, []byte("Exif")) || bytes.Contains(clean, []byte("GPS-test")) {
				t.Fatal("metadata retained")
			}
			thumb, _ := d.Open(a.ThumbnailKey)
			b, _ := os.ReadFile(thumb)
			size, _, e := image.DecodeConfig(bytes.NewReader(b))
			if e != nil || size.Width > 400 || size.Height > 400 {
				t.Fatal("thumbnail invalid")
			}
			d.Discard(a)
			if _, e = os.Stat(path); !os.IsNotExist(e) {
				t.Fatal("rollback cleanup failed")
			}
		})
	}
	for _, input := range [][]byte{[]byte("<?php executable ?>"), make([]byte, 5<<20+1)} {
		if _, e := d.Store(context.Background(), bytes.NewReader(input)); e == nil {
			t.Fatal("invalid upload accepted")
		}
	}
	for _, path := range []string{"../secret", "posts/../../secret", "verification/private.pdf", "posts/test:bad.jpg"} {
		if _, e := d.Open(path); e == nil {
			t.Fatal("unsafe path accepted")
		}
	}
}

func TestWebPContent(t *testing.T) {
	c := config.MarketConfig{MediaRoot: t.TempDir(), MaxImageBytes: 5 << 20, MaxImagePixels: 24000000, MaxImageSide: 1600, ThumbnailSide: 400}
	d := NewDisk(c)
	b, e := os.ReadFile("testdata/sample.webp")
	if e != nil {
		t.Fatal(e)
	}
	a, e := d.Store(context.Background(), bytes.NewReader(b))
	if e != nil || a.MIME != "image/jpeg" {
		t.Fatal("WebP processing failed")
	}
}
