from datetime import datetime

from fastapi import APIRouter, Depends, status
from sqlalchemy import Engine

from .. import schemas
from ..services import activities as service
from .deps import get_engine, get_now

router = APIRouter(prefix="/api/activities", tags=["activities"])


@router.post("", response_model=schemas.TimelineEntry, status_code=status.HTTP_201_CREATED)
def create_activity(body: schemas.ActivityCreate, engine: Engine = Depends(get_engine), now: datetime = Depends(get_now)):
    data = body.model_dump()
    if data["occurred_at"] is None:
        data.pop("occurred_at")
    with engine.begin() as conn:
        return service.create_activity(conn, data, now)


@router.get("/{activity_id}", response_model=schemas.TimelineEntry)
def get_activity(activity_id: int, engine: Engine = Depends(get_engine)):
    with engine.connect() as conn:
        return service.get_activity(conn, activity_id)


@router.patch("/{activity_id}", response_model=schemas.TimelineEntry)
def update_activity(activity_id: int, body: schemas.ActivityUpdate, engine: Engine = Depends(get_engine)):
    with engine.begin() as conn:
        return service.update_activity(conn, activity_id, body.model_dump(exclude_unset=True))


@router.delete("/{activity_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_activity(activity_id: int, engine: Engine = Depends(get_engine)):
    with engine.begin() as conn:
        service.delete_activity(conn, activity_id)
