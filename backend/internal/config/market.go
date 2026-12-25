package config

import (
	"errors"
	"lastbite/internal/ml"
	"strconv"
	"strings"
	"time"
)

func (c MarketConfig) AllowsAssessment(id uint64) bool {
	return c.MLEnabled && (c.stagingSellers || c.MLPostIDs[id])
}

type MarketConfig struct {
	PublicReports                          bool
	stagingSellers                         bool
	MediaRoot                              string
	MaxImageBytes                          int64
	MaxImages, MaxImageSide, ThumbnailSide int
	MaxImagePixels                         int64
	MLEnabled                              bool
	MLPostIDs                              map[uint64]bool
	MLAddress, MLToken                     string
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
	c.PublicReports = get("ML_PUBLIC_REPORTS", "false") == "true"
	c.MLEnabled = get("ML_ENABLED", "false") == "true"
	if v := get("ML_ENABLED", "false"); v != "true" && v != "false" {
		return c, errors.New("invalid ML flag")
	}
	if c.MLEnabled {
		c.MLPostIDs = map[uint64]bool{}
		if get("ML_STAGING_SELLERS", "false") == "true" {
			if get("APP_ENV", "") != "staging" || get("DB_NAME", "") != "lastbite_staging" || get("APP_ORIGIN", "") != "https://localhost:3443" {
				return c, errors.New("staging ML scope rejected")
			}
			c.stagingSellers = true
		} else {
			for _, raw := range strings.Split(get("ML_PROTOTYPE_POST_IDS", ""), ",") {
				id, e := strconv.ParseUint(strings.TrimSpace(raw), 10, 64)
				if e != nil || id == 0 || len(c.MLPostIDs) >= 100 {
					return c, errors.New("controlled ML post IDs required")
				}
				c.MLPostIDs[id] = true
			}
		}
		c.MLAddress = get("ML_SERVICE_ADDRESS", "http://127.0.0.1:18090")
		c.MLToken = get("ML_SERVICE_TOKEN", "")
		if _, e := ml.NewHTTPClient(c.MLAddress, c.MLToken, 15*time.Second); e != nil {
			return c, errors.New("invalid private ML configuration")
		}
	}
	return c, nil
}
