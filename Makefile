# One command per purpose for the whole repository (AGENTS.md section 2).
# Make reads only the ports from .env (PORT for the frontend, API_PORT for the backend). The
# backend gets the whole .env through uv's dotenv parser, which keeps quotes and # intact.
env_value = $(shell sed -n 's/^$(1)=//p' .env 2>/dev/null | tail -n 1)
PORT ?= $(or $(call env_value,PORT),3000)
API_PORT ?= $(or $(call env_value,API_PORT),8000)
export PORT API_PORT
UV_ENV := $(if $(wildcard .env),--env-file $(CURDIR)/.env)

.PHONY: install dev dev-backend dev-frontend test lint format build image data

install:
	cd backend && uv sync
	cd frontend && pnpm install
	cd pipeline && uv sync

dev:
	$(MAKE) -j2 dev-backend dev-frontend

dev-backend:
	cd backend && uv run $(UV_ENV) fastapi dev app/main.py --port $(API_PORT)

dev-frontend:
	cd frontend && pnpm dev --port $(PORT) --strictPort

test:
	cd backend && uv run pytest
	cd frontend && pnpm test
	cd pipeline && uv run pytest

lint:
	cd backend && uv run ruff check . && uv run ruff format --check .
	cd frontend && pnpm lint && pnpm format:check
	cd pipeline && uv run ruff check . && uv run ruff format --check .

format:
	cd backend && uv run ruff format .
	cd frontend && pnpm format
	cd pipeline && uv run ruff format .

build:
	cd frontend && pnpm build

image:
	docker build -t app .

# External data (docs/workflow.md#data): download what is missing into $$DATA_DIR and compute
# data/processed + data/web with the shade pipeline (~10 min on the first run).
data:
	cd pipeline && uv run $(UV_ENV) python -m shademap.run_all
	cd pipeline && uv run $(UV_ENV) python -m shademap.export_web --no-shadows
	cd pipeline && uv run $(UV_ENV) python -m shademap.export_mvp
	cd pipeline && uv run $(UV_ENV) python -m shademap.export_live
