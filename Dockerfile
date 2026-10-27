# One image for the whole app: build the frontend, then serve it from the backend.

FROM node:22-slim AS frontend
WORKDIR /app/frontend
RUN corepack enable
COPY frontend/package.json frontend/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY frontend/ ./
RUN pnpm build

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

# External data (docs/workflow.md#data): the pipeline output is not in Git. Once the data
# bundle exists (docs/plan.md, work package 2), fetch it here and point the backend at it:
# ENV DATA_WEB_DIR=/app/data/web

# Hosting platforms set PORT; 8000 is the local default.
ENV PORT=8000
EXPOSE 8000
CMD ["sh", "-c", "exec uv run --no-sync fastapi run app/main.py --host 0.0.0.0 --port \"$PORT\""]
