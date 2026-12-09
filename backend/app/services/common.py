"""Small helpers shared by the services."""

from __future__ import annotations

from typing import Any

from sqlalchemy import Connection, Table, select

from ..errors import NotFound


def one(conn: Connection, table: Table, record_id: int, message: str) -> dict[str, Any]:
    """The row with this id, as a dict, or NotFound with `message`."""
    row = conn.execute(select(table).where(table.c.id == record_id)).mappings().first()
    if row is None:
        raise NotFound(message)
    return dict(row)


def exists(conn: Connection, table: Table, record_id: int) -> bool:
    return conn.execute(select(table.c.id).where(table.c.id == record_id)).first() is not None


def clean_text(value: Any) -> Any:
    """Trims text, and turns empty text into None, so optional fields are stored as missing."""
    if isinstance(value, str):
        value = value.strip()
        return value or None
    return value


def expected_revenue(value: int, probability: int) -> int:
    """Value × probability ÷ 100, rounded to the dollar (halves round up)."""
    return (value * probability + 50) // 100
