"""Loopback integration verification. Run with the verified private venv."""
import concurrent.futures
import ctypes
import io
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import statistics
import tempfile
import threading
import time
import unittest

import httpx
from fastapi.testclient import TestClient
from PIL import Image
import uvicorn
import service


def memory():
    class Counters(ctypes.Structure):
        _fields_ = [('cb', ctypes.c_ulong), ('faults', ctypes.c_ulong)] + [(k, ctypes.c_size_t) for k in
            ['peak_rss', 'rss', 'peak_paged', 'paged', 'peak_nonpaged', 'nonpaged', 'commit', 'peak_commit']]
    m = Counters(); m.cb = ctypes.sizeof(m)
    ctypes.windll.kernel32.GetCurrentProcess.restype = ctypes.c_void_p
    ctypes.windll.psapi.GetProcessMemoryInfo.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_ulong]
    assert ctypes.windll.psapi.GetProcessMemoryInfo(ctypes.windll.kernel32.GetCurrentProcess(), ctypes.byref(m), m.cb)
    return {'rss': m.rss, 'peak_rss': m.peak_rss}


class Integration(unittest.TestCase):
    def test_actual_http_and_failure_states(self):
        root = Path(os.environ['ML_MODEL_PACKAGE'])
        token = secrets.token_urlsafe(48)
        os.environ['ML_SERVICE_TOKEN'] = token
        headers = {'Authorization': 'Bearer ' + token}
        app = service.create_app()
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]
        server = uvicorn.Server(uvicorn.Config(app, host='127.0.0.1', port=port, access_log=False, log_level='critical'))
        thread = threading.Thread(target=server.run)
        before = memory(); started = time.perf_counter(); thread.start()
        try:
            with httpx.Client(base_url=f'http://127.0.0.1:{port}', timeout=30, trust_env=False) as client:
                for _ in range(600):
                    if server.started: break
                    time.sleep(.05)
                self.assertTrue(server.started)
                self.assertEqual(client.get('/health/live').status_code, 200)
                self.assertEqual(client.get('/health/ready').status_code, 200)
                startup = (time.perf_counter()-started)*1000
                after = memory(); instance = app.state.predictor
                def check_error(r, status):
                    self.assertEqual(r.status_code, status, r.text)
                    self.assertEqual(set(r.json()), {'error'})
                    self.assertEqual(set(r.json()['error']), {'code', 'message'})
                    self.assertNotIn(token, r.text)
                    self.assertNotIn(str(root), r.text)
                def predict(raw, name='image.png'):
                    return client.post('/internal/v1/predict', headers=headers, files={'image': (name, raw)})
                check_error(client.post('/internal/v1/predict', content=b'ignored'), 401)
                check_error(client.post('/internal/v1/predict', headers={'Authorization':'Bearer wrong'}, content=b'ignored'), 401)
                for path in ['/docs', '/redoc', '/openapi.json']:
                    check_error(client.get(path), 404)
                cases = json.loads((root/'fixtures.json').read_text())
                parity=[]
                first=None
                for c in cases:
                    t=time.perf_counter(); r=predict((root/c['name']).read_bytes(), c['name']); ms=(time.perf_counter()-t)*1000
                    if first is None: first=ms
                    self.assertEqual(r.status_code,200,r.text); v=r.json();p=v['p_rotten']
                    self.assertEqual(v['label'],c['label']);self.assertLessEqual(abs(p-c['p_rotten']),.0001)
                    self.assertEqual(v['model_id'],service.MODEL_ID);self.assertEqual(v['notice'],service.NOTICE)
                    self.assertEqual(v['confidence'],max(p,1-p));parity.append({'name':c['name'],'delta':abs(p-c['p_rotten'])})
                def img(mode='RGB',size=(32,32),fmt='PNG',animated=False):
                    b=io.BytesIO();im=Image.new(mode,size);im.save(b,format=fmt,**({'save_all':True,'append_images':[Image.new(mode,size,'white')]} if animated else {}));return b.getvalue()
                raw=(root/'orientation.jpg').read_bytes()
                bad={'empty':b'', 'text':b'not an image','oversize':b'x'*(service.MAX_IMAGE+1),'truncated':raw[:100],
                     'unsupported':img(fmt='GIF'),'transparent':img('RGBA'),'animated':img(animated=True),'pixels':img(size=(4001,4000))}
                for name,data in bad.items():check_error(predict(data),413 if name=='oversize' else 422)
                check_error(client.post('/internal/v1/predict',headers=headers,files={'wrong':('x',b'x')}),422)
                check_error(client.post('/internal/v1/predict',headers={**headers,'Content-Type':'multipart/form-data; boundary=abc'},content=b'not multipart'),400)
                check_error(client.post('/internal/v1/predict',headers=headers,files=[('image',('x',b'x')),('image',('y',b'y'))]),400)
                check_error(client.post('/internal/v1/predict',headers=headers,files={'image':('x',b'x')},data={'path':'forbidden'}),400)
                check_error(client.post('/internal/v1/predict',headers=headers,content=b'x'*(service.MAX_REQUEST+1)),413)
                def chunks():
                    for _ in range(130):yield b'x'*65536
                check_error(client.post('/internal/v1/predict',headers={**headers,'Content-Type':'multipart/form-data; boundary=test'},content=chunks()),413)
                original=instance.predict_bytes
                def failure(raw):raise RuntimeError('private internal detail')
                instance.predict_bytes=failure;check_error(predict(raw),503);instance.predict_bytes=original
                for _ in range(5):self.assertEqual(predict(raw).status_code,200)
                times=[];mem=[]
                for _ in range(30):
                    t=time.perf_counter();self.assertEqual(predict(raw).status_code,200);times.append((time.perf_counter()-t)*1000);mem.append(memory()['rss'])
                barrier=threading.Barrier(6)
                def burst_request():
                    barrier.wait();t=time.perf_counter();r=predict(raw);return r.status_code,(time.perf_counter()-t)*1000
                with concurrent.futures.ThreadPoolExecutor(6) as pool:
                    burst=list(pool.map(lambda _:burst_request(),range(6)))
                self.assertIn(200,[s for s,_ in burst]);self.assertIn(429,[s for s,_ in burst])
                self.assertTrue(all(s in (200,429) for s,_ in burst));self.assertIs(instance,app.state.predictor)
                # Hold one active worker to deterministically test overload and graceful drain.
                entered=threading.Event();release=threading.Event()
                def held(raw):entered.set();release.wait(5);return original(raw)
                instance.predict_bytes=held
                with concurrent.futures.ThreadPoolExecutor(1) as pool:
                    pending=pool.submit(predict,raw);self.assertTrue(entered.wait(5));check_error(predict(raw),429)
                    server.should_exit=True;release.set();self.assertEqual(pending.result().status_code,200)
                self.assertIs(instance,app.state.predictor) if thread.is_alive() and app.state.busy else None
                report={'startup_ms':startup,'first_http_ms':first,'n':30,'warmup':5,'mean_ms':statistics.mean(times),
                    'median_ms':statistics.median(times),'p95_ms':sorted(times)[28],'throughput':1000/statistics.mean(times),
                    'before':before,'after_load':after,'rss_min':min(mem),'rss_max':max(mem),'final':memory(),
                    'parity':parity,'rejections':list(bad),'burst6':burst,'model_reuse':True}
        finally:
            server.should_exit=True;thread.join(30)
        self.assertFalse(thread.is_alive());self.assertFalse(app.state.accepting);self.assertIsNone(app.state.predictor)
        for corrupt in ['missing','manifest','weights']:
            with tempfile.TemporaryDirectory() as d:
                if corrupt == 'manifest':(Path(d)/'checksums.sha256').write_text('corrupt')
                if corrupt == 'weights':
                    for item in root.iterdir():
                        if item.is_file():shutil.copyfile(item,Path(d)/item.name)
                    (Path(d)/'selected_model_state_dict.pt').write_bytes(b'corrupt isolated test weights')
                os.environ['ML_MODEL_PACKAGE']=d
                with TestClient(service.create_app()) as client:
                    self.assertEqual(client.get('/health/live').status_code,200)
                    check_error(client.get('/health/ready'),503)
                    check_error(client.post('/internal/v1/predict',headers=headers),503)
        os.environ['ML_MODEL_PACKAGE']=str(root)
        report['graceful_shutdown']=True;report['missing_corrupt_startup']='PASS'
        print(json.dumps(report))


if __name__ == '__main__':
    unittest.main()
