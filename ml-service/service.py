"""Private CPU adapter. No preprocessing, model artifacts or credentials in Git."""
import asyncio
import hashlib
import importlib.util
import math
import logging
import os
import secrets
from contextlib import asynccontextmanager
from pathlib import Path

import anyio
from fastapi import FastAPI, Request
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartParser
from python_multipart.exceptions import MultipartParseError

MAX_IMAGE = 8 * 1024 * 1024
MAX_REQUEST = MAX_IMAGE + 65536
# The complete body is bounded before parsing. Keep every possible file part
# in memory so malformed multipart cannot leave disk-spooled image artifacts.
MultiPartParser.spool_max_size = MAX_REQUEST + 1
MANIFEST = '717a2c9850eff1ee03808ed3c89009ac23ee8c6821da71901d29eaabf1cf9ee4'
MODEL_ID = 'lastbite-resnet18-epoch9-87c86425789b'
NOTICE = 'Visual estimate only. This model cannot determine whether food is safe to eat.'
# Multipart parser warnings can include input-byte values. Responses are sufficient.
for parser_logger in ('python_multipart.multipart', 'multipart.multipart'):
    logging.getLogger(parser_logger).disabled = True
for parser_namespace in ('python_multipart', 'multipart'):
    logger = logging.getLogger(parser_namespace)
    logger.addHandler(logging.NullHandler())
    logger.propagate = False


def error(status, code):
    return JSONResponse({'error': {'code': code, 'message': code.replace('_', ' ').capitalize()}}, status_code=status)


def load_predictor(root):
    root = Path(root).resolve(strict=True)
    manifest = (root / 'checksums.sha256').read_bytes()
    if hashlib.sha256(manifest).hexdigest() not in (MANIFEST, "3cc563c0a42625230cabb09b512bd45a0ad35679a31adc325c8a244de87d2147"):
        raise ValueError('Integrity check failed')
    for line in manifest.decode('utf-8').splitlines():
        digest, name = line.split('  ', 1)
        target = root / name
        if Path(name).name != name or target.is_symlink() or hashlib.sha256(target.read_bytes()).hexdigest() != digest:
            raise ValueError('Integrity check failed')
    import torch
    if torch.version.cuda is not None:
        raise ValueError('CPU build required')
    torch.set_num_threads(1)
    if torch.get_num_interop_threads() != 1:
        torch.set_num_interop_threads(1)
    spec = importlib.util.spec_from_file_location('verified_ml01_predictor', root / 'predictor.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.Predictor(), module.InvalidImage


def create_app():
    @asynccontextmanager
    async def lifespan(app):
        app.state.predictor = None
        app.state.busy = False
        app.state.token = os.environ.get('ML_SERVICE_TOKEN', '')
        app.state.accepting = False
        try:
            if len(app.state.token) < 32:
                raise ValueError('Service credential required')
            app.state.predictor, app.state.invalid = await anyio.to_thread.run_sync(
                load_predictor, os.environ.get('ML_MODEL_PACKAGE', ''))
            app.state.accepting = True
        except Exception:
            # Health exposes no exception, path, credentials or model contents.
            pass
        yield
        app.state.accepting = False
        while app.state.busy:
            await asyncio.sleep(.01)
        app.state.predictor = None

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

    @app.exception_handler(HTTPException)
    async def http_error(request, exc):
        return error(exc.status_code, 'not_found' if exc.status_code == 404 else 'invalid_request')

    @app.get('/health/live')
    async def live():
        return {'status': 'live'}

    @app.get('/health/ready')
    async def ready():
        return {'status': 'ready'} if app.state.accepting else error(503, 'model_unavailable')

    @app.post('/internal/v1/predict')
    async def predict(request: Request):
        token = app.state.token
        authorization = request.headers.get('authorization', '')
        if len(token) < 32 or not secrets.compare_digest(authorization.encode(), ('Bearer ' + token).encode()):
            return error(401, 'unauthorized')
        if not app.state.accepting:
            return error(503, 'model_unavailable')
        # One event-loop owner; check/set has no intervening await. No waiting queue.
        if app.state.busy:
            return error(429, 'resource_saturated')
        app.state.busy = True
        try:
            length = request.headers.get('content-length')
            if length is not None and (not length.isdecimal() or int(length) > MAX_REQUEST):
                return error(413, 'request_too_large')
            if not request.headers.get('content-type', '').lower().startswith('multipart/form-data;'):
                return error(415, 'multipart_required')

            async def receive_bounded():
                body = bytearray()
                async for chunk in request.stream():
                    if len(body) + len(chunk) > MAX_REQUEST:
                        raise OverflowError()
                    body.extend(chunk)
                return bytes(body)

            body = await asyncio.wait_for(receive_bounded(), timeout=10)
            async def receive():
                return {'type': 'http.request', 'body': body, 'more_body': False}
            bounded = Request(request.scope, receive)
            async with bounded.form(max_files=1, max_fields=0, max_part_size=MAX_IMAGE) as form:
                items = list(form.multi_items())
                if len(items) != 1 or items[0][0] != 'image' or not isinstance(items[0][1], UploadFile):
                    return error(422, 'single_image_required')
                raw = await items[0][1].read(MAX_IMAGE + 1)
                if len(raw) > MAX_IMAGE:
                    return error(413, 'image_too_large')
                try:
                    result = await anyio.to_thread.run_sync(app.state.predictor.predict_bytes, raw)
                except app.state.invalid:
                    return error(422, 'invalid_image')
            p = result.get('p_rotten')
            if (not isinstance(p, (int, float)) or not math.isfinite(p) or not 0 <= p <= 1
                or result.get('model_id') != MODEL_ID or result.get('notice') != NOTICE
                or result.get('label') != ('rotten' if p >= .5 else 'fresh')
                or result.get('confidence') != max(p, 1-p)):
                return error(503, 'invalid_model_output')
            return result
        except asyncio.TimeoutError:
            return error(408, 'upload_timeout')
        except OverflowError:
            return error(413, 'request_too_large')
        except (HTTPException, MultipartParseError):
            return error(400, 'invalid_multipart')
        except Exception:
            return error(503, 'prediction_unavailable')
        finally:
            app.state.busy = False

    return app


if __name__ == '__main__':
    import uvicorn
    uvicorn.run(create_app(), host='127.0.0.1', port=int(os.environ.get('ML_SERVICE_PORT', '18090')),
                workers=1, access_log=False, log_level='warning', timeout_keep_alive=2,
                timeout_graceful_shutdown=30, h11_max_incomplete_event_size=16384)
