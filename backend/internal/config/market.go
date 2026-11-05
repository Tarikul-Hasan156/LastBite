package config

import (
	"errors"
	"strconv"
)

type MarketConfig struct {
	MediaRoot                              string
	MaxImageBytes                          int64
	MaxImages, MaxImageSide, ThumbnailSide int
	MaxImagePixels                         int64
	MLEnabled                              bool
}

func LoadMarket() (MarketConfig, error) {
	c := MarketConfig{MediaRoot: get("PUBLIC_MEDIA_ROOT", "media"), MaxImageBytes: 5 << 20, MaxImages: 5, MaxImageSide: 1600, ThumbnailSide: 400, MaxImagePixels: 24000000}
	vals := []struct {
		key string
		dst *int
	}{{"MAX_POST_IMAGES", &c.MaxImages}, {"MAX_IMAGE_SIDE", &c.MaxImageSide}, {"THUMBNAIL_SIDE", &c.ThumbnailSide}}
	for _, v := range vals {
		if s := get(v.key, ""); s != "" {
			n, e := strconv.Atoi(s)
			if e != nil || n < 1 || n > 10000 {
				return c, errors.New("image processing configuration is invalid")
			}
			*v.dst = n
		}
	}
	if s := get("MAX_IMAGE_BYTES", ""); s != "" {
		n, e := strconv.ParseInt(s, 10, 64)
		if e != nil || n < 1024 || n > 20<<20 {
			return c, errors.New("image upload limit is invalid")
		}
		c.MaxImageBytes = n
	}
	if get("ML_ENABLED", "false") != "false" {
		return c, errors.New("ML prediction is deferred; keep ML_ENABLED=false")
	}
	return c, nil
}
