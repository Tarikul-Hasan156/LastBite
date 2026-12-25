package config

import (
	"encoding/base64"
	"errors"
	"strconv"
	"time"
)

type ClaimsConfig struct {
	Key                            []byte
	KeyVersion                     string
	LockDuration                   time.Duration
	CommitmentPolicy, WindowPolicy string
}

func LoadClaims() (ClaimsConfig, error) {
	c := ClaimsConfig{KeyVersion: get("PICKUP_KEY_VERSION", "v1"), CommitmentPolicy: get("CLAIM_COMMITMENT_POLICY", "reserved_collected"), WindowPolicy: get("CLAIM_WINDOW_POLICY", "current"), LockDuration: 15 * time.Minute}
	raw := get("PICKUP_SECRET_KEY", "")
	if raw == "" && (get("APP_ENV", "development") == "staging" || get("APP_ENV", "development") == "production") {
		return c, errors.New("secure deployments require PICKUP_SECRET_KEY")
	}
	if raw != "" {
		var e error
		c.Key, e = base64.StdEncoding.DecodeString(raw)
		if e != nil || len(c.Key) != 32 {
			return c, errors.New("PICKUP_SECRET_KEY must encode 32 random bytes")
		}
	}
	if v := get("PICKUP_LOCK_MINUTES", ""); v != "" {
		n, e := strconv.Atoi(v)
		if e != nil || n != 15 {
			return c, errors.New("invalid pickup lock duration")
		}
		c.LockDuration = time.Duration(n) * time.Minute
	}
	if c.CommitmentPolicy != "reserved_collected" {
		return c, errors.New("invalid Claim commitment policy")
	}
	if c.WindowPolicy != "current" {
		return c, errors.New("invalid Claim pickup-window policy")
	}
	if len(c.KeyVersion) < 1 || len(c.KeyVersion) > 64 {
		return c, errors.New("invalid pickup key version")
	}
	return c, nil
}
func (c ClaimsConfig) Ready() bool {
	return len(c.Key) == 32 && c.LockDuration > 0 && c.CommitmentPolicy != "" && c.WindowPolicy != ""
}
