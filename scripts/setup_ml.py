"""Install the pinned private CPU bundle. Python 3.10+, CPU Torch and Torchvision for reconstruction."""
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import sys
import tempfile
import urllib.request
import zipfile

REPO = "Tarikul-Hasan156/LastBite"
NAME = "LastBite_ML01_Epoch9_CPU_20261215_000530_731524_BDT.zip"
MANIFEST = "717a2c9850eff1ee03808ed3c89009ac23ee8c6821da71901d29eaabf1cf9ee4"
WEIGHTS = "87c86425789b4d5e78b8788f2650f92a746ff9c4f6298a825225349c7f566c2b"


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def validate(folder):
    manifest = folder / "checksums.sha256"
    if folder.is_symlink() or manifest.is_symlink() or digest(manifest) not in (MANIFEST, "3cc563c0a42625230cabb09b512bd45a0ad35679a31adc325c8a244de87d2147"):
        raise ValueError("manifest")
    expected = {"checksums.sha256"}
    for line in manifest.read_text().splitlines():
        sha, name = line.split("  ")
        item = folder / name
        if not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]*", name) or item.is_symlink() or digest(item) != sha:
            raise ValueError("artifact")
        expected.add(name)
    if {p.name for p in folder.iterdir()} != expected:
        raise ValueError("unexpected files")
    if digest(folder / "selected_model_state_dict.pt") != WEIGHTS:
        raise ValueError("weights")


class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not newurl.startswith("https://"):
            raise ValueError("redirect")
        redirected = super().redirect_request(req, fp, code, msg, headers, newurl)
        if redirected:
            redirected.remove_header("Authorization")
        return redirected


def fetch(url, accept, limit):
    request = urllib.request.Request(url, headers={"Accept": accept})
    token = os.getenv("GH_TOKEN") or os.getenv("GITHUB_TOKEN")
    if token and url.startswith("https://api.github.com/"):
        request.add_unredirected_header("Authorization", "Bearer " + token)
    with urllib.request.build_opener(SafeRedirect()).open(request, timeout=120) as response:
        data = response.read(limit + 1)
        if len(data) > limit:
            raise ValueError("size")
        return data


import base64
HEAD_SHA = "95f4b0172f187af0921ce7697632ae518299823c736fcc880cb4cdcff9bde1e2"
BASE_SHA = "f37072fd47e89c5e827621c5baffa7500819f7896bbacec160b1a16c560e07ec"
RUNTIME = Path(__file__).resolve().parent / "ml01"


def reconstruct(folder):
    import torch
    from io import BytesIO
    import importlib.util

    if torch.version.cuda or sys.byteorder != "little":
        raise ValueError("use CPU PyTorch on a little-endian host")
    torch.set_num_threads(1)
    sys.dont_write_bytecode = True
    if os.getenv("LB_ML_HEAD"):
        raw = Path(os.environ["LB_ML_HEAD"]).read_bytes()
    else:
        api = "https://api.github.com/repos/" + REPO + "/releases/"
        meta = json.loads(fetch(api + "tags/ml-v1.1.0", "application/vnd.github+json", 200000))
        asset, = [x for x in meta["assets"] if x["name"] == "lastbite-head.json"]
        raw = fetch(api + "assets/" + str(int(asset["id"])), "application/octet-stream", 65536)
    if hashlib.sha256(raw).hexdigest() != HEAD_SHA:
        raise ValueError("head")
    head = json.loads(raw)
    if os.getenv("LB_ML_BACKBONE"):
        data = Path(os.environ["LB_ML_BACKBONE"]).read_bytes()
    else:
        data = fetch("https://download.pytorch.org/models/resnet18-f37072fd.pth",
                     "application/octet-stream", 50000000)
    if hashlib.sha256(data).hexdigest() != BASE_SHA:
        raise ValueError("backbone")
    state = torch.load(BytesIO(data), map_location="cpu", weights_only=True)
    folder.mkdir(parents=True)
    # Interleave original archive framing (no tensor payloads) with verified data.
    with (folder / "selected_model_state_dict.pt").open("xb") as out:
        for prefix, key in json.loads((RUNTIME / "layout.json").read_bytes()):
            out.write(base64.b64decode(prefix, validate=True))
            if not key:
                break
            if key in head:
                tensor = torch.tensor(head[key], dtype=torch.float32)
            elif key.endswith(".num_batches_tracked"):
                tensor = torch.zeros((), dtype=torch.int64)
            else:
                tensor = state[key]
            out.write(tensor.detach().numpy().tobytes())
    for name in ("predictor.py", "__init__.py", "fixtures.json", "pattern.png",
                 "mono.png", "orientation.jpg", "checksums.sha256"):
        shutil.copyfile(RUNTIME / name, folder / name)
    validate(folder)
    spec = importlib.util.spec_from_file_location("verified_predictor", folder / "predictor.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    predictor = module.Predictor()
    for row in json.loads((folder / "fixtures.json").read_bytes()):
        result = predictor.predict_bytes((folder / row["name"]).read_bytes())
        if (result["model_id"] != "lastbite-resnet18-epoch9-87c86425789b"
                or result["label"] != row["label"]
                or not abs(result["p_rotten"] - row["p_rotten"]) <= 0.0001):
            raise ValueError("reference prediction")





def main(sha):
    base = Path(os.getenv("LB_ML_HOME") or Path.home() / ".lastbite-ml").resolve()
    repo = Path(__file__).resolve().parents[1]
    if base.is_relative_to(repo):
        raise ValueError("choose an external private directory")
    base.mkdir(mode=0o700, parents=True, exist_ok=True)
    target = base / ("ml-v1.0.0-" + sha[:12])
    folder = target / "lastbite_ml01"
    if target.exists() or target.is_symlink():
        if target.is_symlink():
            raise ValueError("installation link")
        validate(folder)
    else:
        with tempfile.TemporaryDirectory(dir=base) as temp:
            stage = Path(temp) / "stage"
            if not os.getenv("LB_ML_ZIP"):
                reconstruct(stage / "lastbite_ml01")
            else:
                archive = Path(os.environ["LB_ML_ZIP"])
                if digest(archive) != sha:
                    raise ValueError("ZIP checksum")
                stage = Path(temp) / "stage"
                with zipfile.ZipFile(archive) as z:
                    if len(z.infolist()) != 13 or sum(f.file_size for f in z.infolist()) > 50000000:
                        raise ValueError("archive size")
                    for item in z.infolist():
                        if not re.fullmatch(r"lastbite_ml01/[A-Za-z0-9_][A-Za-z0-9_.-]*", item.filename):
                            raise ValueError("archive path")
                        path = stage / item.filename
                        path.parent.mkdir(parents=True, exist_ok=True)
                        with z.open(item) as src, path.open("xb") as dst:
                            shutil.copyfileobj(src, dst)
            validate(stage / "lastbite_ml01")
            stage.rename(target)
    env = base / "ml-v1.env"
    if not env.exists():
        token = os.getenv("LB_PRIVATE_ML_TOKEN") or secrets.token_hex(32)
        if not re.fullmatch(r"[A-Za-z0-9_+=/-]{32,256}", token) or "'" in str(folder) or "\n" in str(folder):
            raise ValueError("configuration")
        with tempfile.NamedTemporaryFile(mode="w", dir=base, delete=False, encoding="utf8") as f:
            f.write(f"LB_PRIVATE_MODEL_DIR='{folder.as_posix()}'\nLB_PRIVATE_ML_TOKEN='{token}'\n")
        os.replace(f.name, env)
    elif folder.as_posix() not in env.read_text(encoding="utf8"):
        raise ValueError("existing configuration differs")
    print("Verified ML-01 installation. Compose environment:", env)


if __name__ == "__main__":
    try:
        main(sys.argv[1])
    except Exception as exc:
        print("ML setup failed:", type(exc).__name__, getattr(exc, "code", ""),
              "Check release access, checksums and private directory. Existing model retained.", file=sys.stderr)
        sys.exit(1)
