package config

import (
	"errors"
	"net"
	"regexp"
	"strings"
)

// Test counters may be isolated without resetting state or lowering limits.
// Native/staging/production cannot enable this test-only override.
func TestRateNamespace(c Config, redisAddress string, redisDB int, origin string) (string, error) {
	scope := get("TEST_RATE_NAMESPACE", "")
	if scope == "" {
		return "", nil
	}
	host, _, e := net.SplitHostPort(redisAddress)
	loopback := func(v string) bool { return v == "localhost" || (net.ParseIP(v) != nil && net.ParseIP(v).IsLoopback()) }
	if e != nil || !loopback(host) || !loopback(c.DBHost) || c.DBName != "lastbite_schema_test" || redisDB != 1 || origin != "http://localhost:3001" || !regexp.MustCompile(`^[a-z0-9_-]{1,64}$`).MatchString(scope) {
		return "", errors.New("test rate namespace requires the explicit isolated browser environment")
	}
	return scope, nil
}

// Web/worker separation is opt-in; local installations retain the existing all mode.
func Runtime() (string, []string, error) {
	mode := get("APP_PROCESS", "all")
	if mode != "all" && mode != "web" && mode != "worker" {
		return "", nil, errors.New("APP_PROCESS must be all, web or worker")
	}
	proxies := []string{}
	if raw := get("TRUSTED_PROXIES", ""); raw != "" {
		for _, value := range strings.Split(raw, ",") {
			value = strings.TrimSpace(value)
			_, network, e := net.ParseCIDR(value)
			if e != nil || network == nil {
				return "", nil, errors.New("TRUSTED_PROXIES requires explicit CIDR networks")
			}
			ones, _ := network.Mask.Size()
			if ones == 0 {
				return "", nil, errors.New("trust-all proxy networks are prohibited")
			}
			proxies = append(proxies, value)
		}
	}
	return mode, proxies, nil
}
