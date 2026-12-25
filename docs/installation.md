# Local installation

## Marketplace without inference

Use Git, Go 1.26.11, PowerShell 7 and Docker Compose v2 with Linux containers. Clone the repository and enter its root. On a **fresh** machine run:

```powershell
git clone https://github.com/Tarikul-Hasan156/LastBite.git
cd LastBite
./deploy/scripts/local-staging.ps1 init
./deploy/scripts/local-staging.ps1 start -Build
```

Trust the generated CA only on the test machine. Open https://localhost:3443. Use Mailpit for local mail. Do not reinitialize an existing installation. The staging runner targets migration 25; back up existing data and verify database identity, server UUID and clean migration state before upgrading. Never force a version.

## Alternative fresh installation with private ML

Local staging only. Install Git, Docker Engine with Compose v2 (Linux containers), Go 1.26.11, PowerShell 7 and Python 3.13 (python on Windows, python3 on Linux). Public assets need no GitHub token. No weights are committed.

```sh
git clone -b main https://github.com/Tarikul-Hasan156/LastBite.git
cd LastBite
# In an isolated Python 3.13 environment:
python -m pip install torch==2.11.0 torchvision==0.26.0 --index-url https://download.pytorch.org/whl/cpu
python -m pip install Pillow==13.0.0 numpy==2.1.3
# Choose one (run with the environment active):
pwsh -File scripts/setup-ml.ps1
sh scripts/setup-ml.sh
```

Run the following in PowerShell 7 on either OS, only on a fresh machine. The initializer creates private local TLS/DB/Mailpit settings; start runs guarded migrations through 25 on lastbite_staging. Trust the generated local CA only on the test machine.

```powershell
git clone https://github.com/Tarikul-Hasan156/LastBite.git
cd LastBite
./deploy/scripts/local-staging.ps1 init
docker build -t lastbite-ml:13 ml-service
./deploy/scripts/local-staging.ps1 start -Build
$argsML = @('compose','-p','lastbite-local-staging','--env-file','deploy/.local-staging/.env','--env-file',"$HOME/.lastbite-ml/ml-v1.env",'-f','deploy/compose.staging.yml','-f','deploy/compose.local-staging.yml','-f','deploy/compose.local-ml.yml')
docker @argsML up -d --no-deps inference backend worker
docker @argsML exec -T backend wget -qO- http://172.29.241.2:18090/health/ready
```

Setup generates a private service token unless LB_PRIVATE_ML_TOKEN is supplied. Keep the generated env file private; it provides LB_PRIVATE_MODEL_DIR and the token. The installer verifies the ml-v1.1.0 head and official ResNet-18 separately, reconstructs the exact CPU model and checks three fixture predictions. For offline use set LB_ML_HEAD and LB_ML_BACKBONE to local paths for lastbite-head.json and [resnet18-f37072fd.pth](https://download.pytorch.org/models/resnet18-f37072fd.pth). Leave LB_ML_ZIP unset unless restoring a verified legacy private archive. Valid cached installations are reused. Use a separate LB_ML_HOME for an isolated installation and adjust the Compose env-file path accordingly. The overlay mounts the package read-only and enables only local staging at https://localhost:3443, never production.

## Native local development

Use the existing Workbench MySQL Server and `lastbite` database. Never replace an existing private environment with the example or start a duplicate MySQL Server. Private credentials/keys belong in the ignored root environment, not examples or source. Preserve existing encryption keys.

With the existing local configuration and Go toolchain available:

```powershell
cd backend
./start-backend.ps1
```

The script validates the existing database connection and starts the API; it does not recreate schema/data. Redis and the configured safe development SMTP service must also be available.

In a second terminal, with Node 24:

```sh
cd frontend
npm ci
npm run dev
```

Open http://localhost:3000. Process liveness is `/live`; dependency readiness is `/ready`; legacy `/health` remains compatible. Do not launch another server on an occupied port.

## Testing

Go integration tests require explicitly isolated loopback `LASTBITE_TEST_DSN` with base database `lastbite_schema_test`. Without it integration tests skip; a bare passing unit run is not database verification. Phase 6 recovery needs compatible mysql/mysqldump clients and `LASTBITE_TEST_MYSQL_BIN`; Redis failure/restart tests use designated test DB 2.

```sh
cd backend
go test ./... -count=1 -timeout=10m
go vet ./...
```

Browser tests default to isolated http://localhost:3001 and require backend SQL/Redis isolation attestation before any mutating scenario. Native localhost:3000 and arbitrary targets are rejected. A separately labelled localhost:3002 production smoke requires explicit read-only mode and excludes mutating tests.
