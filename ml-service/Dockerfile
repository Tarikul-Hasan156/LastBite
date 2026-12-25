FROM python:3.13-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 OMP_NUM_THREADS=1
COPY requirements.lock.txt .
RUN pip install --no-cache-dir --only-binary=:all: --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.lock.txt
COPY service.py .
USER 65532
CMD ["python","-m","uvicorn","service:create_app","--factory","--host","172.29.241.2","--port","18090","--no-access-log","--no-proxy-headers"]
