from fastapi.testclient import TestClient

from app.main import app


def test_health_tra_200() -> None:
    res = TestClient(app).get("/api/v1/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}
