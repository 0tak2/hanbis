FROM python:3.11-slim-bookworm
COPY --from=ghcr.io/astral-sh/uv:0.13.9 /uv /usr/local/bin/uv
ENV PYTHONUNBUFFERED=1 PADDLE_PDX_CACHE_HOME=/models/paddlex PADDLE_HOME=/models/paddle PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK=True
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 libgl1 libglib2.0-0 && rm -rf /var/lib/apt/lists/*
COPY apps/ocr-worker/pyproject.toml apps/ocr-worker/uv.lock ./
RUN uv sync --frozen --no-dev
COPY apps/ocr-worker/hanbis_ocr ./hanbis_ocr
EXPOSE 8000
CMD ["uv", "run", "--no-sync", "uvicorn", "hanbis_ocr.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
