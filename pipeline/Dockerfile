# Data pipeline in a container (docker-compose.yml, service `data`): fills the mounted /app/data
# like `make data`. Skips everything when the data is already there.

FROM python:3.12-slim
# osmium (extract_osm.py) links against libexpat, which the slim image does not ship.
RUN apt-get update && apt-get install -y --no-install-recommends libexpat1 && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir uv==0.11.32
WORKDIR /app/pipeline
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY shademap/ ./shademap/

CMD ["sh", "-c", "if [ -f /app/data/processed/live/bike_edges.parquet ] && [ -f /app/data/web/buildings.geojson ] && [ -f /app/data/web/mvp/bike_graph.json ]; then echo 'data present, nothing to do (delete data/processed/live to recompute)'; else set -e; uv run --no-sync python -m shademap.run_all; uv run --no-sync python -m shademap.export_web --no-shadows; uv run --no-sync python -m shademap.export_mvp; uv run --no-sync python -m shademap.export_live; fi"]
