# Private ML-01 CPU adapter

Stage12.3 only. No Go wiring, database access, public deployment or frontend changes. Keep the application's ML_ENABLED=false.

Use the Stage12.2 verified private CPU venv/package. From this directory, install only service additions using that venv's Python:

```powershell
& $python -m pip install -r requirements-test.txt -c requirements.lock.txt --index-url https://pypi.org/simple
$env:ML_MODEL_PACKAGE = $env:LB_PRIVATE_MODEL_DIR
# Set ML_SERVICE_TOKEN through a private process environment/secret mechanism.
# It must contain at least32 characters. Never put its value in Git or logs.
& $python service.py
```

Here `$python` is the existing private venv's Scripts/python.exe. For clean reproduction, first install the exact CPU runtime from official PyTorch CPU wheels as Stage12.2 describes; requirements.lock.txt records the complete tested environment including +cpu packages. No model file belongs in this directory. The service additions do not require reinstalling the verified runtime.

One Uvicorn worker, loopback127.0.0.1, default port18090 (ML_SERVICE_PORT override), one Torch thread. The fixed verified package manifest and every listed artifact are checked before importing/constructing Predictor. Missing token or failed initialization leaves readiness503 and predictions disabled. Restart after fixing configuration/artifacts; no hidden live reload/download.

GET /health/live returns200; GET /health/ready returns200 only after successful load. Docs/OpenAPI endpoints are disabled. POST /internal/v1/predict requires Authorization: Bearer with the process secret and exactly one multipart file named image. Caller filename/MIME are not trusted; bytes go to the unchanged Predictor. No URLs/paths/model uploads are interpreted. Response is the original model_id,label,p_rotten,confidence,notice JSON with full float serialization.

Prediction admission occurs before reading/decoding: no waiting queue, concurrent excess429. File limit8MiB; whole multipart request limit8MiB+64KiB (including absent/chunked Content-Length); upload receive deadline10s. Parser limits one file/zero fields; spooled uploads are closed on every form-context exit. Predictor enforces JPEG/PNG,16million pixels, opaque still images and strict decoding. Model inference runs off the event loop; admission remains held until its thread finishes, including shutdown drain. An in-process Torch call cannot safely be forcibly killed; no hard compute deadline is claimed. Future Go deadlines must not create unbounded abandoned work.

The parser's spool threshold exceeds the bounded whole request: image parts remain in memory, with no disk-spooled upload artifacts. Memory includes a bounded body copy/parser/file buffer for the single admitted request. This threshold relies on the pinned Starlette parser contract.

Errors:401 unauthorized;413 request/file too large;415 multipart required;422 missing/single-file/input-image validation;400 malformed multipart;408 upload timeout;429 saturated;503 unavailable/prediction failure/invalid result. JSON errors contain only code/message. No fabricated labels, traceback, internal path or credentials in responses; access logging and multipart byte-value warnings are disabled. Private network isolation is still required: this is not a public hostile-traffic/DDOS gateway or production deployment approval.

Graceful server shutdown stops accepting connections, drains active work and clears readiness/model reference during lifespan teardown. Default graceful server budget30s; externally force-killed processes cannot guarantee graceful completion.

Run real loopback integration tests/benchmark with package environment configured:

```powershell
& $python verify_service.py
```

It generates its own ephemeral in-memory token, uses three supplied synthetic fixtures, tests invalid/auth/size/overload/error/startup cases, and stops its temporary loopback server. Missing/corrupt tests use isolated temporary copies, never alter the verified package. HTTPx test-client deprecation warning is recorded; assertions remain active. Benchmark process includes the in-process server/client test harness and negative-input allocations, not isolated production-server memory. See the Stage12.3 report for exact executed outcomes and limitations.

Future Stage12.4 contract: authenticated Go resolves authorized image bytes and calls this private endpoint; it must retain the notice, raw score precision, idempotent generation/image/model association and stale-result protection. Core publication must not depend on model availability. No low-confidence policy or produce detector exists. Supported training produce is limited to the verified contract; unknown images may still receive confident predictions. No safety/shelf-life claim.
