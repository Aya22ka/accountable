from datetime import date, datetime

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import Engine

from .. import schemas
from ..services import deals as service
from ..services import timeline
from .deps import get_engine, get_now, get_today

router = APIRouter(tags=["deals"])


@router.get("/api/deals", response_model=list[schemas.Deal])
def list_deals(engine: Engine = Depends(get_engine), today: date = Depends(get_today)):
    with engine.connect() as conn:
        return service.list_deals(conn, today)


@router.post("/api/deals", response_model=schemas.DealDetail, status_code=status.HTTP_201_CREATED)
def create_deal(
    body: schemas.DealCreate,
    engine: Engine = Depends(get_engine),
    today: date = Depends(get_today),
    now: datetime = Depends(get_now),
):
    data = body.model_dump()
    if data["probability"] is None:
        data.pop("probability")
    with engine.begin() as conn:
        return service.create_deal(conn, data, today, now)


@router.get("/api/deals/{deal_id}", response_model=schemas.DealDetail)
def get_deal(deal_id: int, engine: Engine = Depends(get_engine), today: date = Depends(get_today)):
    with engine.connect() as conn:
        return service.get_deal(conn, deal_id, today)


@router.patch("/api/deals/{deal_id}", response_model=schemas.DealDetail)
def update_deal(
    deal_id: int,
    body: schemas.DealUpdate,
    engine: Engine = Depends(get_engine),
    today: date = Depends(get_today),
    now: datetime = Depends(get_now),
):
    with engine.begin() as conn:
        return service.update_deal(conn, deal_id, body.model_dump(exclude_unset=True), today, now)


@router.post("/api/deals/{deal_id}/move", response_model=schemas.DealDetail)
def move_deal(
    deal_id: int,
    body: schemas.DealMove,
    engine: Engine = Depends(get_engine),
    today: date = Depends(get_today),
    now: datetime = Depends(get_now),
):
    with engine.begin() as conn:
        return service.move_deal(conn, deal_id, body.stage, body.before_id, body.after_id, today, now)


@router.get("/api/deals/{deal_id}/delete-impact", response_model=schemas.DealDeleteImpact)
def delete_impact(deal_id: int, engine: Engine = Depends(get_engine)):
    with engine.connect() as conn:
        return service.delete_impact(conn, deal_id)


@router.delete("/api/deals/{deal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_deal(deal_id: int, engine: Engine = Depends(get_engine)):
    with engine.begin() as conn:
        service.delete_deal(conn, deal_id)


@router.get("/api/deals/{deal_id}/timeline", response_model=schemas.TimelinePage)
def deal_timeline(deal_id: int, offset: int = Query(0, ge=0), engine: Engine = Depends(get_engine)):
    with engine.connect() as conn:
        service._require(conn, deal_id)
        return timeline.deal_timeline(conn, deal_id, offset)


@router.get("/api/pipeline", response_model=schemas.Pipeline)
def pipeline(engine: Engine = Depends(get_engine), today: date = Depends(get_today)):
    with engine.connect() as conn:
        return service.pipeline(conn, today)
