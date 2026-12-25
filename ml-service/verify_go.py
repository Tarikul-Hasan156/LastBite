"""Private test orchestration, not Go application integration/deployment."""
import os
import secrets
import socket
import subprocess
import threading
import time
import uvicorn
import service

os.environ['ML_SERVICE_TOKEN'] = secrets.token_urlsafe(48)
with socket.socket() as sock:
    sock.bind(('127.0.0.1',0));port=sock.getsockname()[1]
app=service.create_app()
server=uvicorn.Server(uvicorn.Config(app,host='127.0.0.1',port=port,access_log=False,log_level='critical'))
thread=threading.Thread(target=server.run);thread.start()
try:
    for _ in range(600):
        if server.started:break
        time.sleep(.05)
    if not server.started or not app.state.accepting:raise RuntimeError('Private test model unavailable')
    env=os.environ.copy();env['LASTBITE_ML_TEST_ADDRESS']=f'http://127.0.0.1:{port}'
    env['LASTBITE_ML_TEST_TOKEN']=env['ML_SERVICE_TOKEN']
    result=subprocess.run(['C:/Program Files/Go/bin/go.exe','test','-v','-count=1','-timeout=5m',
        './internal/ml','./internal/config','./tests/integration','-run','TestML24|TestHTTPContract'],cwd='../backend',env=env)
finally:
    server.should_exit=True;thread.join(30)
    if thread.is_alive():raise RuntimeError('Test service did not stop')
raise SystemExit(result.returncode)
