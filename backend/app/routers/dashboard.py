from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy import Engine

from .. import schemas
from ..services import dashboard as service
from .deps import get_engine, get_today

router = APIRouter(tags=["dashboard"])


@router.get("/api/dashboard", response_model=schemas.Dashboard)
def dashboard(
    range: Literal["3m", "6m", "12m", "ytd"] = "12m",
    engine: Engine = Depends(get_engine),
    today: date = Depends(get_today),
):
    with engine.connect() as conn:
        return service.dashboard(conn, range, today)


@router.get("/api/today")
def today_on_server(today: date = Depends(get_today)) -> dict:
    """Today's date as the server sees it, so the browser and the server agree on late and overdue."""
    return {"today": today.isoformat()}
