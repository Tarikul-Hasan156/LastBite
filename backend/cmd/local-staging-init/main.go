// local-staging-init creates new disposable staging credentials and a local TLS CA.
// It never reads native settings and refuses to overwrite existing private state.
package main

import (
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/base64"
	"encoding/hex"
	"encoding/pem"
	"flag"
	"fmt"
	"math/big"
	"net"
	"os"
	"path/filepath"
	"time"
)

func random() string {
	b := make([]byte, 32)
	if _, e := rand.Read(b); e != nil {
		panic("random source unavailable")
	}
	return hex.EncodeToString(b)
}
func main() {
	dir := flag.String("directory", "../deploy/.local-staging", "new private staging directory")
	flag.Parse()
	if e := run(*dir); e != nil {
		fmt.Fprintln(os.Stderr, "Local staging initialization refused or failed; existing files were preserved.")
		os.Exit(1)
	}
	fmt.Println("Private local staging configuration generated; no credentials displayed.")
}
func run(dir string) error {
	if _, e := os.Stat(dir); !os.IsNotExist(e) {
		return fmt.Errorf("target already exists")
	}
	if e := os.Mkdir(dir, 0700); e != nil {
		return e
	}
	write := func(name string, b []byte) error { return os.WriteFile(filepath.Join(dir, name), b, 0600) }
	caKey, e := rsa.GenerateKey(rand.Reader, 3072)
	if e != nil {
		return e
	}
	now := time.Now()
	ca := &x509.Certificate{SerialNumber: big.NewInt(now.UnixNano()), Subject: pkix.Name{CommonName: "LastBite disposable local staging CA"}, NotBefore: now.Add(-time.Hour), NotAfter: now.AddDate(0, 3, 0), IsCA: true, BasicConstraintsValid: true, KeyUsage: x509.KeyUsageCertSign | x509.KeyUsageCRLSign}
	caDER, e := x509.CreateCertificate(rand.Reader, ca, ca, &caKey.PublicKey, caKey)
	if e != nil {
		return e
	}
	if e = write("ca.crt", pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: caDER})); e != nil {
		return e
	}
	// No CA private key is retained. Certificates are recreated only in a new explicit environment.
	for i, name := range []string{"mailpit", "frontend"} {
		key, e := rsa.GenerateKey(rand.Reader, 2048)
		if e != nil {
			return e
		}
		cert := &x509.Certificate{SerialNumber: big.NewInt(now.UnixNano() + int64(i) + 1), Subject: pkix.Name{CommonName: name}, DNSNames: []string{name}, NotBefore: now.Add(-time.Hour), NotAfter: ca.NotAfter, KeyUsage: x509.KeyUsageDigitalSignature | x509.KeyUsageKeyEncipherment, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}}
		if name == "frontend" {
			cert.DNSNames = []string{"localhost"}
			cert.IPAddresses = []net.IP{net.ParseIP("127.0.0.1"), net.ParseIP("::1")}
		}
		der, e := x509.CreateCertificate(rand.Reader, cert, ca, &key.PublicKey, caKey)
		if e != nil {
			return e
		}
		if e = write(name+".crt", pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der})); e != nil {
			return e
		}
		if e = write(name+".key", pem.EncodeToMemory(&pem.Block{Type: "RSA PRIVATE KEY", Bytes: x509.MarshalPKCS1PrivateKey(key)})); e != nil {
			return e
		}
	}
	key := func() string { b := make([]byte, 32); rand.Read(b); return base64.StdEncoding.EncodeToString(b) }
	env := fmt.Sprintf("APP_ENV=staging\nAPP_ORIGIN=https://localhost:3443\nSTAGING_HOST=localhost\nJWT_SECRET=%s\nAUTH_EMAIL_KEY=%s\nPICKUP_SECRET_KEY=%s\nPICKUP_KEY_VERSION=v1\nMYSQL_ROOT_PASSWORD=%s\nDB_PASSWORD=%s\nREDIS_PASSWORD=%s\nSMTP_HOST=mailpit\nSMTP_PORT=1025\nSMTP_FROM=20234103156@cse.bubt.edu.bd\nSMTP_USER=\nSMTP_PASSWORD=\nEMAIL_VERIFICATION_TTL_MINUTES=30\nADMIN_NAME=Local Staging Admin\nADMIN_EMAIL=phase7-admin@example.test\nADMIN_PASSWORD=%s\nTRUSTED_PROXIES=\n", random(), key(), key(), random(), random(), random(), random())
	return write(".env", []byte(env))
}
