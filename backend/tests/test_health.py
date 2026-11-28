from fastapi.testclient import TestClient

from app.main import app


def test_health_tra_200() -> None:
    res = TestClient(app).get("/api/v1/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_tat_app_thi_dong_engine(monkeypatch) -> None:
    """Engine gắn với event loop; mỗi TestClient một loop, nên lifespan phải dispose khi tắt."""
    from fastapi.testclient import TestClient

    import app.main as main

    calls: list[int] = []

    async def fake_dispose() -> None:
        calls.append(1)

    monkeypatch.setattr(main, "dispose_engine", fake_dispose)
    with TestClient(main.create_app()):
        assert calls == []
    assert calls == [1]
