from fastapi.testclient import TestClient

from app.main import create_app


def test_health(db_file):
    with TestClient(create_app()) as client:
        reply = client.get("/api/health")
    assert reply.status_code == 200
    assert reply.json() == {"status": "ok"}
