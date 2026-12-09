"""Today and now. Services take them as parameters, so tests can fix the date.

Calendar dates (close dates, follow-up dates) use the computer's local date.
Timestamps are stored in UTC, without a time zone, and sent to the browser with a "Z".
"""

from datetime import UTC, date, datetime


def today() -> date:
    """Today's date on this computer."""
    return datetime.now().astimezone().date()


def now() -> datetime:
    """The current time, in UTC, as stored in the database."""
    return utc_now()


def utc_now() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None)


def to_utc_naive(value: datetime) -> datetime:
    """A timestamp from the browser, in UTC without a time zone, ready to store."""
    if value.tzinfo is None:
        return value
    return value.astimezone(UTC).replace(tzinfo=None)
