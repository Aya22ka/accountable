"""Settings read from the environment.

ACCOUNTABLE_DB          path of the SQLite file (default: data/accountable.db in the repo root)
ACCOUNTABLE_TEST_MODE   "1" registers the test-only reset endpoint
"""

import os
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = REPO_ROOT / "data" / "accountable.db"


def db_path() -> Path:
    value = os.environ.get("ACCOUNTABLE_DB")
    return Path(value).resolve() if value else DEFAULT_DB_PATH


def test_mode() -> bool:
    return os.environ.get("ACCOUNTABLE_TEST_MODE") == "1"
