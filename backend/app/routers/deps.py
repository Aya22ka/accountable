"""Shared dependencies: the database and the clock. Tests override `get_today` and `get_now`."""

from datetime import date, datetime

from fastapi import Request
from sqlalchemy import Engine

from .. import clock


def get_engine(request: Request) -> Engine:
    return request.app.state.engine


def get_today() -> date:
    return clock.today()


def get_now() -> datetime:
    return clock.now()
