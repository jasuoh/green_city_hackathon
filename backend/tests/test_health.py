from fastapi.testclient import TestClient

from app.main import app


def test_health() -> None:
    response = TestClient(app).get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_prototype_is_served() -> None:
    response = TestClient(app).get("/prototype/")
    assert response.status_code == 200
    assert "Cool &amp; Safe" in response.text
