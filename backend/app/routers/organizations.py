from datetime import date

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy import Engine

from .. import schemas
from ..services import organizations as service
from ..services import timeline
from .deps import get_engine, get_today

router = APIRouter(prefix="/api/organizations", tags=["organizations"])


@router.get("", response_model=list[schemas.OrganizationRow])
def list_organizations(engine: Engine = Depends(get_engine)):
    with engine.connect() as conn:
        return service.list_organizations(conn)


@router.post("", response_model=schemas.Organization, status_code=status.HTTP_201_CREATED)
def create_organization(body: schemas.OrganizationCreate, engine: Engine = Depends(get_engine)):
    with engine.begin() as conn:
        return service.create_organization(conn, body.model_dump())


@router.get("/{org_id}", response_model=schemas.OrganizationDetail)
def get_organization(org_id: int, engine: Engine = Depends(get_engine), today: date = Depends(get_today)):
    with engine.connect() as conn:
        return service.get_organization(conn, org_id, today)


@router.patch("/{org_id}", response_model=schemas.Organization)
def update_organization(org_id: int, body: schemas.OrganizationUpdate, engine: Engine = Depends(get_engine)):
    with engine.begin() as conn:
        return service.update_organization(conn, org_id, body.model_dump(exclude_unset=True))


@router.get("/{org_id}/delete-impact", response_model=schemas.OrganizationDeleteImpact)
def delete_impact(org_id: int, engine: Engine = Depends(get_engine)):
    with engine.connect() as conn:
        return service.delete_impact(conn, org_id)


@router.delete("/{org_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_organization(org_id: int, engine: Engine = Depends(get_engine)):
    with engine.begin() as conn:
        service.delete_organization(conn, org_id)


@router.get("/{org_id}/timeline", response_model=schemas.TimelinePage)
def organization_timeline(org_id: int, offset: int = Query(0, ge=0), engine: Engine = Depends(get_engine)):
    with engine.connect() as conn:
        service._require(conn, org_id)
        return timeline.organization_timeline(conn, org_id, offset)
