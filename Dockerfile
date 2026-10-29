# syntax=docker/dockerfile:1
# One image for the whole app: build the frontend, then serve it from the backend.

FROM node:22-slim AS frontend
WORKDIR /app/frontend
RUN corepack enable
COPY frontend/package.json frontend/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY frontend/ ./
RUN pnpm build

# The full city data (docs/workflow.md#deploy): the release asset made by shademap.bundle,
# downloaded with the build secret gh_token (a GitHub token that can read this repo).
# Without the secret (CI, `make image`) the image has only the sample: /api/health says "sample".
FROM python:3.13-slim AS data
ARG DATA_TAG=data-2026-10-29
ARG DATA_SHA256=d9045220eb1028a63e715a698897d0fcc87b474f4dfbf4ced5eb2f0452b5f544
COPY pipeline/shademap/bundle.py /bundle.py
RUN --mount=type=secret,id=gh_token,required=false mkdir /live && python /bundle.py fetch /live \
    --tag "$DATA_TAG" --sha256 "$DATA_SHA256" --token-file /run/secrets/gh_token

FROM python:3.13-slim
RUN pip install --no-cache-dir uv==0.11.32
WORKDIR /app/backend
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY backend/ ./
# The backend imports the shadow geometry from the pipeline package (app/shade.py).
COPY pipeline/shademap /app/pipeline/shademap
# Map page served by the backend at /prototype/ (data/web is mounted, see docker-compose.yml).
COPY prototype /app/prototype
# Committed sample (about 600 × 600 m): the API falls back to it without the full data.
COPY data/sample /app/data/sample
RUN uv sync --locked --no-dev
COPY --from=frontend /app/frontend/dist /app/frontend/dist
# Empty without the secret: the backend then falls back to data/sample (app/shade.py).
# DATA_AREA=demo (render.yaml, free plan with 512 MB RAM) keeps only the demo area around the
# Marktplatz, experimenta, Harmonie and 42 (shademap/clip.py); /api/health then says "demo".
ARG DATA_AREA=city
RUN --mount=type=bind,from=data,source=/live,target=/live mkdir -p /app/data/processed && \
    if [ -z "$(ls /live)" ]; then mkdir /app/data/processed/live; \
    elif [ "$DATA_AREA" = demo ]; then cd /app/pipeline && /app/backend/.venv/bin/python -m shademap.clip demo /live /app/data/processed/live; \
    else cp -r /live /app/data/processed/live; fi

# Hosting platforms set PORT; 8000 is the local default.
ENV PORT=8000
# Less memory (measured in a 512 MB container, 2026-10-29): pyarrow's default pool keeps what
# reading the parquet files took (about 150 MB), and glibc gives every request thread its own heap.
ENV ARROW_DEFAULT_MEMORY_POOL=system MALLOC_ARENA_MAX=2
EXPOSE 8000
# The venv's own fastapi, not `uv run`: one process less, no extra start-up peak.
CMD ["sh", "-c", "exec .venv/bin/fastapi run app/main.py --host 0.0.0.0 --port \"$PORT\""]
