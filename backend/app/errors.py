"""Errors the services raise. `main.py` turns them into plain-word replies (spec 4.4)."""


class NotFound(Exception):
    """A record that doesn't exist. Becomes 404 with the message as `detail`."""

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class Invalid(Exception):
    """Input that breaks a rule. Becomes 422 with the field at fault and the message."""

    def __init__(self, field: str, message: str):
        super().__init__(message)
        self.field = field
        self.message = message
