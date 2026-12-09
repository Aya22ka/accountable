"""The six pipeline stages (spec 4.3)."""

from typing import Literal

Stage = Literal["new", "qualified", "proposal", "negotiation", "won", "lost"]

STAGES: tuple[Stage, ...] = ("new", "qualified", "proposal", "negotiation", "won", "lost")
OPEN_STAGES: tuple[Stage, ...] = ("new", "qualified", "proposal", "negotiation")
CLOSED_STAGES: tuple[Stage, ...] = ("won", "lost")

# The funnel's order. Lost is not a step: a lost deal counts up to the furthest stage it reached.
FUNNEL_STAGES: tuple[Stage, ...] = ("new", "qualified", "proposal", "negotiation", "won")

LABELS: dict[str, str] = {
    "new": "New",
    "qualified": "Qualified",
    "proposal": "Proposal",
    "negotiation": "Negotiation",
    "won": "Won",
    "lost": "Lost",
}

USUAL_PROBABILITY: dict[str, int] = {
    "new": 10,
    "qualified": 25,
    "proposal": 50,
    "negotiation": 75,
    "won": 100,
    "lost": 0,
}


def is_open(stage: str) -> bool:
    return stage in OPEN_STAGES


def funnel_rank(stage: str) -> int:
    """How far along the funnel a stage is. Lost never counts, so it ranks below New."""
    return FUNNEL_STAGES.index(stage) if stage in FUNNEL_STAGES else -1


def further(current: str, candidate: str) -> str:
    """The further of two stages along the funnel, for `furthest_stage`."""
    return candidate if funnel_rank(candidate) > funnel_rank(current) else current
