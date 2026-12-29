import os
from datetime import datetime


SETTING_DEFAULTS = {
    "GEMINI_MODEL": "gemini-3.5-flash-lite",
    "GEMINI_TIMEOUT_SECONDS": "30",
    "GEMINI_EXTRACTION_TIMEOUT_SECONDS": "90",
    "GEMINI_API_KEY": "",
    "SESSION_MAX_AGE_SECONDS": "28800",
    "LOG_LEVEL": "INFO",
}


def upgrade(conn):
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS application_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
        """
    )
    now = os.getenv("PDI_MIGRATION_NOW", "")
    if not now:
        now = datetime.utcnow().isoformat()
    for key, default in SETTING_DEFAULTS.items():
        value = os.getenv(key, default).strip()
        conn.execute(
            """
            INSERT OR IGNORE INTO application_settings (key, value, updated_at)
            VALUES (?, ?, ?)
            """,
            (key, value, now),
        )
