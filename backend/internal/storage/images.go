package storage

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"github.com/disintegration/imaging"
	_ "golang.org/x/image/webp"
	"image"
	"image/jpeg"
	"image/png"
	"io"
	"lastbite/internal/authn"
	"lastbite/internal/config"
	"lastbite/internal/model"
	"os"
	"path/filepath"
	"strings"
)

var ErrImage = errors.New("Use a valid JPEG, PNG or WebP within the configured size and pixel limits")

type Images interface {
	Store(context.Context, io.Reader) (model.FoodImage, error)
	Discard(model.FoodImage)
	Open(string) (string, error)
}
type Disk struct {
	Config config.MarketConfig
	slots  chan struct{}
}

func NewDisk(c config.MarketConfig) *Disk { return &Disk{Config: c, slots: make(chan struct{}, 2)} }
func (d *Disk) Store(ctx context.Context, reader io.Reader) (model.FoodImage, error) {
	var asset model.FoodImage
	select {
	case d.slots <- struct{}{}:
		defer func() { <-d.slots }()
	case <-ctx.Done():
		return asset, ctx.Err()
	}
	body, e := io.ReadAll(io.LimitReader(reader, d.Config.MaxImageBytes+1))
	if e != nil || int64(len(body)) > d.Config.MaxImageBytes || len(body) == 0 {
		return asset, ErrImage
	}
	bounds, format, e := image.DecodeConfig(bytes.NewReader(body))
	if e != nil || (format != "jpeg" && format != "png" && format != "webp") || bounds.Width <= 0 || bounds.Height <= 0 || int64(bounds.Width)*int64(bounds.Height) > d.Config.MaxImagePixels {
		return asset, ErrImage
	}
	decoded, e := imaging.Decode(bytes.NewReader(body), imaging.AutoOrientation(true))
	if e != nil {
		return asset, ErrImage
	}
	original := imaging.Fit(decoded, d.Config.MaxImageSide, d.Config.MaxImageSide, imaging.Lanczos)
	thumb := imaging.Fit(original, d.Config.ThumbnailSide, d.Config.ThumbnailSide, imaging.Lanczos)
	extension, mime := ".jpg", "image/jpeg"
	if format == "png" {
		extension, mime = ".png", "image/png"
	}
	encode := func(img image.Image) ([]byte, error) {
		var b bytes.Buffer
		var e error
		if extension == ".png" {
			encoder := png.Encoder{CompressionLevel: png.BestCompression}
			e = encoder.Encode(&b, img)
		} else {
			e = jpeg.Encode(&b, img, &jpeg.Options{Quality: 85})
		}
		return b.Bytes(), e
	}
	processed, e := encode(original)
	if e != nil {
		return asset, ErrImage
	}
	thumbnail, e := encode(thumb)
	if e != nil {
		return asset, ErrImage
	}
	id := authn.Random()
	asset = model.FoodImage{StorageKey: "posts/" + id + extension, ThumbnailKey: "posts/" + id + "-thumb" + extension, MIME: mime, Size: int64(len(processed)), Width: original.Bounds().Dx(), Height: original.Bounds().Dy()}
	sum := sha256.Sum256(processed)
	asset.SHA256 = sum[:]
	if e = os.MkdirAll(filepath.Join(d.Config.MediaRoot, "posts"), 0755); e != nil {
		return model.FoodImage{}, errors.New("image storage unavailable")
	}
	if e = os.WriteFile(filepath.Join(d.Config.MediaRoot, filepath.FromSlash(asset.StorageKey)), processed, 0644); e != nil {
		return model.FoodImage{}, errors.New("image storage unavailable")
	}
	if e = os.WriteFile(filepath.Join(d.Config.MediaRoot, filepath.FromSlash(asset.ThumbnailKey)), thumbnail, 0644); e != nil {
		d.Discard(asset)
		return model.FoodImage{}, errors.New("image storage unavailable")
	}
	return asset, nil
}
func (d *Disk) Open(key string) (string, error) {
	if !strings.HasPrefix(key, "posts/") || strings.Contains(key, "..") || strings.ContainsAny(key, ":\\") || filepath.Base(key) != strings.TrimPrefix(key, "posts/") {
		return "", os.ErrNotExist
	}
	base, e := filepath.Abs(d.Config.MediaRoot)
	if e != nil {
		return "", e
	}
	base, e = filepath.EvalSymlinks(base)
	if e != nil {
		return "", e
	}
	path, e := filepath.EvalSymlinks(filepath.Join(base, filepath.FromSlash(key)))
	if e != nil || !strings.HasPrefix(path, base+string(os.PathSeparator)) {
		return "", os.ErrNotExist
	}
	return path, nil
}
func (d *Disk) Discard(asset model.FoodImage) {
	for _, key := range []string{asset.StorageKey, asset.ThumbnailKey} {
		if path, e := d.Open(key); e == nil {
			_ = os.Remove(path)
		}
	}
}
