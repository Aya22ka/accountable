"""With 3,000 records of each kind, the list endpoints, the pipeline and the dashboard
each answer within 300 ms (NFR-1 leaves the rest of the second for the browser)."""

import time

import pytest
from fastapi.testclient import TestClient

from app import seed
from app.main import create_app
from app.routers.deps import get_now, get_today

from .conftest import NOW, TODAY

LIMIT_SECONDS = 0.3


@pytest.fixture(scope="module")
def large_client(tmp_path_factory):
    import os

    path = tmp_path_factory.mktemp("large") / "large.db"
    os.environ["ACCOUNTABLE_DB"] = str(path)
    try:
        from app.db import make_engine

        engine = make_engine(path)
        seed.load(engine, "large", TODAY, NOW)
        engine.dispose()
        app = create_app()
        app.dependency_overrides[get_today] = lambda: TODAY
        app.dependency_overrides[get_now] = lambda: NOW
        with TestClient(app) as client:
            yield client
    finally:
        os.environ.pop("ACCOUNTABLE_DB", None)


@pytest.mark.parametrize(
    "path",
    [
        "/api/organizations",
        "/api/contacts",
        "/api/deals",
        "/api/pipeline",
        "/api/dashboard?range=12m",
        "/api/dashboard?range=3m",
    ],
)
def test_answers_within_300_ms_with_large_data(large_client, path):
    large_client.get(path)  # warm up
    timings = []
    for _ in range(3):
        started = time.perf_counter()
        reply = large_client.get(path)
        timings.append(time.perf_counter() - started)
        assert reply.status_code == 200
    best = min(timings)
    print(f"{path}: {best * 1000:.0f} ms")
    assert best < LIMIT_SECONDS, f"{path} took {best * 1000:.0f} ms"


def test_large_data_really_is_large(large_client):
    assert len(large_client.get("/api/deals").json()) >= 3000
    assert len(large_client.get("/api/organizations").json()) >= 3000
