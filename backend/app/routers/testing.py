"""POST /api/test/reset, for the end-to-end tests only.

`main.py` registers this router only when ACCOUNTABLE_TEST_MODE=1, so it can't exist in normal use.
It runs the same code as `npm run seed`.
"""

from typing import Literal

from fastapi import APIRouter, Depends
from sqlalchemy import Engine

from .. import seed
from .deps import get_engine

router = APIRouter(tags=["testing"])


@router.post("/api/test/reset")
def reset(size: Literal["sample", "large", "empty"] = "sample", engine: Engine = Depends(get_engine)) -> dict:
    seed.load(engine, size)
    return {"status": "ok", "size": size}
