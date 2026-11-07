// Read-only local smoke checks. Never starts cloudflared or signs into a real account.
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const ca = fs.readFileSync(path.join(__dirname, '../.local-staging/ca.crt'));
const request = (port, route, headers = {}, method = 'GET', body) =>
  new Promise((resolve, reject) => {
    const req = https.request({ hostname: 'localhost', servername: 'localhost', port, path: route, ca, method, headers,
      timeout: 10000, rejectUnauthorized: true }, res => {
      let data = ''; res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, data }));
    });
    req.on('error', reject); req.on('timeout', () => req.destroy(new Error('Local TLS timeout')));
    if (body) req.write(body); req.end();
  });
let passed = 0;
function check(ok, name) { if (!ok) throw new Error(name); passed++; console.log(`PASS ${name}`); }
(async () => {
  for (const host of ['disabled.invalid', 'forged.invalid', 'synthetic-test-only.trycloudflare.com']) {
    const r = await request(3444, '/', { Host: host, 'X-Forwarded-Host': 'synthetic-test-only.trycloudflare.com', 'X-Forwarded-Proto': 'https' });
    check(r.status === 503, 'closed gate rejects supplied and forged hosts');
    check(r.headers['x-lastbite-tunnel-edge'] === 'lastbite-staging' && r.headers['x-lastbite-tunnel-gate'] === 'closed', 'closed 503 has explicit LastBite origin markers');
  }
  for (const route of ['/ready', '/api/v1/admin/operations', '/.env', '/mailpit', '/metrics']) {
    check((await request(3444, route)).status === 503, 'closed gate blocks diagnostic/private paths');
  }
  const app = await request(3443, '/');
  check(app.status === 200, 'localhost staging remains available');
  check(app.headers['content-security-policy']?.includes("frame-ancestors 'none'"), 'frontend CSP remains present');
  check(app.headers['permissions-policy']?.includes('camera=(self)'), 'camera secure-origin policy preserved');
  check(app.headers['strict-transport-security'], 'HTTPS HSTS preserved');
  for (const route of ['/api/v1/me', '/api/v1/admin/sellers']) {
    check((await request(3443, route)).status === 401, 'unauthenticated privileged access rejected');
  }
  check((await request(3443, '/api/v1/admin/operations')).status === 404, 'operations hidden at local edge');
  const csrf = await request(3443, '/api/v1/auth/csrf');
  check(csrf.status === 200, 'existing CSRF endpoint available');
  const cookies = csrf.headers['set-cookie'] || [];
  check(cookies.some(c => c.startsWith('__Host-lastbite_csrf=') && /; Secure/i.test(c) && /SameSite=Strict/i.test(c)), 'CSRF cookie remains host-only Secure SameSite Strict');
  const token = JSON.parse(csrf.data).csrf_token;
  const cookie = cookies.map(c => c.split(';')[0]).join('; ');
  const wrong = await request(3443, '/api/v1/auth/login', {
    Origin: 'https://forged.invalid', Cookie: cookie, 'X-CSRF-Token': token, 'Content-Type': 'application/json'
  }, 'POST', '{}');
  check(wrong.status === 403 && JSON.parse(wrong.data).error.code === 'CSRF_REJECTED', 'forged origin rejected even with valid CSRF pair');
  console.log(`${passed} read-only local HTTPS checks passed; no account login or Internet tunnel.`);
})().catch(error => { console.error(error.message); process.exitCode = 1; });
