from datetime import date

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import Engine

from .. import schemas
from ..services import contacts as service
from ..services import timeline
from .deps import get_engine, get_today

router = APIRouter(prefix="/api/contacts", tags=["contacts"])


@router.get("", response_model=list[schemas.ContactRow])
def list_contacts(status: schemas.Status | None = None, engine: Engine = Depends(get_engine)):
    with engine.connect() as conn:
        return service.list_contacts(conn, status)


@router.post("", response_model=schemas.Contact, status_code=status.HTTP_201_CREATED)
def create_contact(body: schemas.ContactCreate, engine: Engine = Depends(get_engine)):
    with engine.begin() as conn:
        return service.create_contact(conn, body.model_dump())


@router.get("/{contact_id}", response_model=schemas.ContactDetail)
def get_contact(contact_id: int, engine: Engine = Depends(get_engine), today: date = Depends(get_today)):
    with engine.connect() as conn:
        return service.get_contact(conn, contact_id, today)


@router.patch("/{contact_id}", response_model=schemas.Contact)
def update_contact(contact_id: int, body: schemas.ContactUpdate, engine: Engine = Depends(get_engine)):
    with engine.begin() as conn:
        return service.update_contact(conn, contact_id, body.model_dump(exclude_unset=True))


@router.get("/{contact_id}/delete-impact", response_model=schemas.ContactDeleteImpact)
def delete_impact(contact_id: int, engine: Engine = Depends(get_engine)):
    with engine.connect() as conn:
        return service.delete_impact(conn, contact_id)


@router.delete("/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_contact(contact_id: int, engine: Engine = Depends(get_engine)):
    with engine.begin() as conn:
        service.delete_contact(conn, contact_id)


@router.get("/{contact_id}/timeline", response_model=schemas.TimelinePage)
def contact_timeline(contact_id: int, offset: int = Query(0, ge=0), engine: Engine = Depends(get_engine)):
    with engine.connect() as conn:
        service._require(conn, contact_id)
        return timeline.contact_timeline(conn, contact_id, offset)
