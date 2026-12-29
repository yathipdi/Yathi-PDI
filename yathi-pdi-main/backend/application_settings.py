import os
from datetime import datetime

try:
    from .database import get_db
except ImportError:
    from database import get_db


DEFAULTS = {
    "GEMINI_MODEL": "gemini-3.5-flash-lite",
    "GEMINI_TIMEOUT_SECONDS": "30",
    "GEMINI_EXTRACTION_TIMEOUT_SECONDS": "90",
    "GEMINI_API_KEY": "",
    "SESSION_MAX_AGE_SECONDS": "28800",
    "LOG_LEVEL": "INFO",
}


def get_setting(key, default=None):
    fallback = os.getenv(key, default if default is not None else DEFAULTS.get(key, ""))
    conn = get_db()
    try:
        row = conn.execute(
            "SELECT value FROM application_settings WHERE key = ?",
            (key,),
        ).fetchone()
        return row["value"].strip() if row else str(fallback).strip()
    finally:
        conn.close()


def get_settings(keys=None):
    names = list(keys or DEFAULTS)
    conn = get_db()
    try:
        placeholders = ",".join("?" for _ in names)
        rows = conn.execute(
            f"SELECT key, value FROM application_settings WHERE key IN ({placeholders})",
            names,
        ).fetchall()
    finally:
        conn.close()
    values = {row["key"]: row["value"] for row in rows}
    for key in names:
        if key not in values:
            values[key] = os.getenv(key, DEFAULTS.get(key, "")).strip()
    return values


def update_settings(values):
    now = datetime.utcnow().isoformat()
    conn = get_db()
    try:
        for key, value in values.items():
            if key not in DEFAULTS:
                continue
            normalized = str(value).strip()
            conn.execute(
                """
                INSERT INTO application_settings (key, value, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
                """,
                (key, normalized, now),
            )
            os.environ[key] = normalized
        conn.commit()
    finally:
        conn.close()
    env_file = os.getenv("PDI_ENV_FILE", "").strip()
    if env_file:
        try:
            env_path = os.path.abspath(env_file)
            with open(env_path, encoding="utf-8") as env_stream:
                lines = env_stream.read().splitlines()
            current = {}
            for line in lines:
                key, separator, value = line.partition("=")
                if separator:
                    current[key.strip()] = value.strip()
            for key, value in values.items():
                if key in DEFAULTS:
                    current[key] = str(value).strip()
            with open(env_path, "w", encoding="utf-8") as env_stream:
                for key, value in current.items():
                    env_stream.write(f"{key}={value}\n")
        except OSError:
            pass
