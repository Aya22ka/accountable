"""Today and the current time, given to routes as dependencies so tests can fix them."""

from datetime import date, datetime
from typing import Annotated

from fastapi import Depends

from accountable import db

Today = Annotated[date, Depends(db.local_today)]
Now = Annotated[datetime, Depends(db.utc_now)]
