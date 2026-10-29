from fastapi.testclient import TestClient

from app.main import app


def test_health() -> None:
    response = TestClient(app).get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_prototype_is_served() -> None:
    response = TestClient(app).get("/prototype/")
    assert response.status_code == 200
    assert "Cool &amp; Safe" in response.text


async def _thread_tokens() -> float:
    from anyio import to_thread

    return to_thread.current_default_thread_limiter().total_tokens


def test_worker_threads_limit_parallel_requests(monkeypatch) -> None:
    # the Render free plan (render.yaml): fewer requests computing at once, less memory
    monkeypatch.setenv("WORKER_THREADS", "3")
    with TestClient(app) as client:
        assert client.portal.call(_thread_tokens) == 3
