"""Fixtures: a fresh database in a temp folder for each test, a fixed today
(Wednesday 9 December 2026), and helpers to make records."""

from __future__ import annotations

import shutil
from datetime import date, datetime
from pathlib import Path
from typing import Any

import pytest
from sqlalchemy import Connection, Engine

from app.db import create_tables, make_engine
from app.services import activities as activity_service
from app.services import contacts as contact_service
from app.services import deals as deal_service
from app.services import organizations as org_service

TODAY = date(2026, 12, 9)
NOW = datetime(2026, 12, 9, 14, 0, 0)


@pytest.fixture
def db_file(tmp_path, monkeypatch):
    path = tmp_path / "test.db"
    monkeypatch.setenv("ACCOUNTABLE_DB", str(path))
    monkeypatch.delenv("ACCOUNTABLE_TEST_MODE", raising=False)
    return path


@pytest.fixture(scope="session")
def empty_db_template(tmp_path_factory) -> Path:
    """An empty database with every table, made once. Copying it takes about 2 ms; making the tables, about 100."""
    path = tmp_path_factory.mktemp("template") / "empty.db"
    engine = make_engine(path)
    create_tables(engine)
    engine.dispose()  # the last connection closing writes the WAL back into the file
    return path


@pytest.fixture
def engine(db_file, empty_db_template) -> Engine:
    shutil.copyfile(empty_db_template, db_file)
    engine = make_engine(db_file)
    yield engine
    engine.dispose()


@pytest.fixture
def conn(engine) -> Connection:
    """One connection for the test, committed as it goes, like a series of requests."""
    with engine.connect() as connection:
        yield connection


class Make:
    """Makes records through the services, with sensible defaults."""

    def __init__(self, conn: Connection):
        self.conn = conn

    def _commit(self):
        self.conn.commit()

    def org(self, name: str = "Acme Corp", **fields: Any) -> dict:
        result = org_service.create_organization(self.conn, {"name": name, **fields})
        self._commit()
        return result

    def contact(self, name: str = "Ada Lovelace", **fields: Any) -> dict:
        result = contact_service.create_contact(self.conn, {"name": name, **fields})
        self._commit()
        return result

    def deal(self, name: str = "Acme renewal", **fields: Any) -> dict:
        data = {"name": name, "value": 10_000, "close_date": date(2027, 1, 15), **fields}
        result = deal_service.create_deal(self.conn, data, TODAY, NOW)
        self._commit()
        return result

    def activity(self, description: str = "Called", **fields: Any) -> dict:
        now = fields.pop("now", NOW)
        result = activity_service.create_activity(self.conn, {"description": description, **fields}, now)
        self._commit()
        return result


@pytest.fixture
def make(conn) -> Make:
    return Make(conn)
