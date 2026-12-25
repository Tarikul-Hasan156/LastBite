"""LastBite ML-01. CPU-only two-class prototype. Public API: Predictor().predict_bytes(raw)."""
from pathlib import Path
from io import BytesIO
from hashlib import sha256
import math
import torch
from torchvision.models import resnet18
from torchvision import transforms
from torchvision.transforms import InterpolationMode
from PIL import Image, ImageOps, ImageFile

MODEL_SHA256 = "87c86425789b4d5e78b8788f2650f92a746ff9c4f6298a825225349c7f566c2b"
MODEL_ID = "lastbite-resnet18-epoch9-" + MODEL_SHA256[:12]
LABELS = ("fresh", "rotten")
MAX_BYTES = 8 * 1024 * 1024
MAX_PIXELS = 16_000_000
THRESHOLD = 0.5
PREPROCESS = {'decode': 'Pillow EXIF transpose then RGB', 'resize': [224, 224], 'interpolation': 'bilinear', 'crop': 'none; full image retained', 'antialias': True, 'scale': 'uint8 / 255', 'mean': [0.485, 0.456, 0.406], 'std': [0.229, 0.224, 0.225]}
PRODUCE = ['banana', 'bittermelon', 'cucumber', 'eggplant', 'orange', 'papaya', 'pineapple', 'tomato']
NOTICE = "Visual estimate only. This model cannot determine whether food is safe to eat."

class InvalidImage(ValueError):
    """Invalid or unsupported upload."""

def _decode(raw):
    if not isinstance(raw, bytes) or not 0 < len(raw) <= MAX_BYTES:
        raise InvalidImage("Expected a nonempty JPEG or PNG of at most 8 MiB.")
    if ImageFile.LOAD_TRUNCATED_IMAGES:
        raise RuntimeError("Strict Pillow decoding is required.")
    try:
        with Image.open(BytesIO(raw), formats=["JPEG", "PNG"]) as src:
            if src.width * src.height > MAX_PIXELS or getattr(src, "n_frames", 1) != 1:
                raise InvalidImage("Use one still image of at most 16 megapixels.")
            if src.format == "JPEG" and not raw.rstrip().endswith(b"\xff\xd9"):
                raise InvalidImage("Incomplete JPEG.")
            if "A" in src.getbands() or "transparency" in src.info:
                raise InvalidImage("Use an opaque RGB image.")
            src.verify()
        with Image.open(BytesIO(raw), formats=["JPEG", "PNG"]) as src:
            src.load()
            return ImageOps.exif_transpose(src).convert("RGB")
    except InvalidImage:
        raise
    except (OSError, ValueError, SyntaxError, TypeError, IndexError, OverflowError,
            Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
        raise InvalidImage("Cannot decode this image.") from exc

class Predictor:
    def __init__(self):
        path = Path(__file__).resolve().with_name("selected_model_state_dict.pt")
        data = path.read_bytes()
        if sha256(data).hexdigest() != MODEL_SHA256:
            raise RuntimeError("Unexpected LastBite weights.")
        obj = torch.load(BytesIO(data), map_location="cpu", weights_only=True)
        expected = dict(format_version=1, architecture="torchvision_resnet18", num_classes=2,
                        selected_epoch=9, label_index={"fresh":0,"rotten":1}, preprocessing=PREPROCESS,
                        preprocessing_id="e3272535cd68e1a270681532dd4f35c342ece99534ffb423050be0adb917fb82", protocol_id="5d7fbe0d973c7c2aa7ca6d8caeeb0dc1bfa6be658c4e210c61ddd90e6bce6f45", training_config_id="f0ad6009990d0ec5b9cca8d5413d569ba090215caa287b819cfd7514a77fa203",
                        head_evaluation_math='CPU float64 per-row multiply/sum over the 512 stored float32 features')
        if any(obj.get(k) != v for k,v in expected.items()):
            raise RuntimeError("Model metadata mismatch.")
        net = resnet18(weights=None, num_classes=2).cpu().float()
        net.load_state_dict(obj["model_state_dict"], strict=True)
        self.weight = net.fc.weight.detach().cpu().double().clone()
        self.bias = net.fc.bias.detach().cpu().double().clone()
        net.fc = torch.nn.Identity()
        self.backbone = net.requires_grad_(False).eval()
        self.transform = transforms.Compose([
            transforms.Resize((224,224), interpolation=InterpolationMode.BILINEAR, antialias=True),
            transforms.ToTensor(), transforms.Normalize(PREPROCESS["mean"], PREPROCESS["std"])])

    @torch.inference_mode()
    def predict_bytes(self, raw):
        image = _decode(raw)
        x = self.transform(image).unsqueeze(0).cpu().float()
        with torch.autocast(device_type="cpu", enabled=False):
            features = self.backbone(x).double()
            logits = (features[:,None,:] * self.weight[None,:,:]).sum(dim=2) + self.bias[None,:]
            if not torch.isfinite(logits).all().item():
                raise RuntimeError("Invalid model output.")
            p = float(torch.softmax(logits, dim=1)[0,1].item())
        if not math.isfinite(p) or not 0 <= p <= 1:
            raise RuntimeError("Invalid score.")
        return {"model_id":MODEL_ID, "label":LABELS[int(p>=THRESHOLD)], "p_rotten":p,
                "confidence":max(p,1-p), "notice":NOTICE}
