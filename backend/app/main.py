"""The FastAPI app: tables, routers, first-start sample data and plain-word errors."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import seed
from .config import db_path, test_mode
from .db import create_tables, make_engine
from .errors import Invalid, NotFound
from .routers import activities, contacts, dashboard, deals, organizations

# Plain words for each field, used in validation messages.
FIELD_LABELS = {
    "name": "a name",
    "description": "a description",
    "value": "a value in US dollars",
    "close_date": "a close date",
    "probability": "a probability",
    "occurred_at": "when it happened",
    "follow_up_date": "a follow-up date",
    "stage": "a stage",
    "status": "a status",
    "type": "a type",
    "email": "an email",
    "website": "a website",
}


def open_database(app: FastAPI) -> None:
    """Creates the tables. Only a missing database file gets the sample data (DATA-2, DATA-6)."""
    path = db_path()
    is_new = not path.exists()
    engine = make_engine(path)
    create_tables(engine)
    if is_new:
        seed.load(engine, "sample")
    app.state.engine = engine


def plain_message(error: dict) -> tuple[str, str]:
    """The field at fault and a plain message, from one of Pydantic's errors."""
    location = [str(part) for part in error.get("loc", ()) if part not in ("body", "query", "path")]
    field = location[0] if location else ""
    label = FIELD_LABELS.get(field, "a value")
    kind = error.get("type", "")
    context = error.get("ctx") or {}
    if kind == "missing" or kind == "string_too_short":
        message = f"Enter {label}"
    elif kind == "greater_than_equal":
        message = f"Must be {context.get('ge')} or more"
    elif kind == "less_than_equal":
        message = f"Must be {context.get('le')} or less"
    elif kind == "string_too_long":
        message = f"Must be {context.get('max_length')} characters or fewer"
    elif kind.startswith("int_"):
        message = "Enter a whole number"
    elif kind.startswith("date") or kind.startswith("datetime"):
        message = "Enter a date" if "date" in field else "Enter a date and time"
    elif kind == "literal_error":
        message = f"Choose {label}"
    elif kind.startswith("bool"):
        message = "Choose yes or no"
    else:
        message = f"Check {label}"
    return field, message


def create_app() -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        open_database(app)
        yield
        app.state.engine.dispose()

    app = FastAPI(title="Accountable", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)

    @app.exception_handler(NotFound)
    async def not_found(_request: Request, error: NotFound):
        return JSONResponse(status_code=404, content={"detail": error.message})

    @app.exception_handler(Invalid)
    async def invalid(_request: Request, error: Invalid):
        return JSONResponse(
            status_code=422,
            content={
                "detail": error.message,
                "field": error.field,
                "errors": [{"field": error.field, "message": error.message}],
            },
        )

    @app.exception_handler(RequestValidationError)
    async def bad_input(_request: Request, error: RequestValidationError):
        errors = []
        for item in error.errors():
            field, message = plain_message(item)
            if not any(e["field"] == field for e in errors):
                errors.append({"field": field, "message": message})
        first = errors[0] if errors else {"field": "", "message": "Check the details and try again"}
        return JSONResponse(
            status_code=422, content={"detail": first["message"], "field": first["field"], "errors": errors}
        )

    @app.exception_handler(IntegrityError)
    async def conflict(_request: Request, _error: IntegrityError):
        return JSONResponse(
            status_code=409,
            content={"detail": "That change couldn't be saved because a linked record has changed. Refresh and try again."},
        )

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_request: Request, error: StarletteHTTPException):
        detail = error.detail
        if error.status_code == 404 and detail == "Not Found":
            detail = "Not found"
        elif error.status_code == 405:
            detail = "That action isn't allowed here"
        return JSONResponse(status_code=error.status_code, content={"detail": detail}, headers=error.headers)

    @app.get("/api/health")
    def health() -> dict:
        return {"status": "ok"}

    for module in (organizations, contacts, deals, activities, dashboard):
        app.include_router(module.router)

    if test_mode():
        from .routers import testing

        app.include_router(testing.router)

    return app


app = create_app()
