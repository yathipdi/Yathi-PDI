import secrets
import os
import shutil
import sqlite3
from pathlib import Path

import uvicorn


def _ensure_desktop_environment() -> None:
    data_dir = Path(os.environ["PDI_DATA_DIR"]).expanduser()
    data_dir.mkdir(parents=True, exist_ok=True)
    env_file = data_dir / "desktop.env"

    if not env_file.is_file():
        session_secret = secrets.token_urlsafe(48)
        env_file.write_text(
            "\n".join(
                (
                    "APP_ENV=desktop",
                    "PDI_DESKTOP=1",
                    f"SESSION_SECRET={session_secret}",
                    "SESSION_MAX_AGE_SECONDS=28800",
                    "GEMINI_MODEL=gemini-3.5-flash-lite",
                    "GEMINI_TIMEOUT_SECONDS=30",
                    "GEMINI_EXTRACTION_TIMEOUT_SECONDS=90",
                    "GEMINI_API_KEY=",
                    "LOG_LEVEL=INFO",
                )
            )
            + "\n",
            encoding="utf-8",
        )
    else:
        lines = env_file.read_text(encoding="utf-8").splitlines()
        values = {}
        for line in lines:
            key, separator, value = line.partition("=")
            if separator:
                values[key.strip()] = value.strip().strip('"').strip("'")
        session_secret = values.get("SESSION_SECRET", "").strip()
        if len(session_secret) < 32:
            session_secret = secrets.token_urlsafe(48)
            rewritten = [line for line in lines if not line.strip().startswith("SESSION_SECRET=")]
            rewritten.append(f"SESSION_SECRET={session_secret}")
            env_file.write_text("\n".join(rewritten) + "\n", encoding="utf-8")

        if not any(line.strip() == "PDI_DESKTOP=1" for line in lines):
            env_file.write_text(
                env_file.read_text(encoding="utf-8").rstrip() + "\nPDI_DESKTOP=1\n",
                encoding="utf-8",
            )

    os.environ["PDI_ENV_FILE"] = str(env_file)
    os.environ["APP_ENV"] = "desktop"
    os.environ["PDI_DESKTOP"] = "1"


def _migrate_first_launch_database() -> None:
    target = Path(os.environ["PDI_DATABASE_PATH"]).expanduser()
    legacy = os.getenv("PDI_LEGACY_DATABASE_PATH", "").strip()
    if target.exists() or not legacy:
        return
    source = Path(legacy).expanduser()
    if not source.is_file():
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, target)
    source_conn = sqlite3.connect(str(source))
    target_conn = sqlite3.connect(str(target))
    try:
        source_conn.close()
        target_conn.execute("PRAGMA integrity_check").fetchone()
    finally:
        target_conn.close()


def main() -> None:
    _ensure_desktop_environment()
    _migrate_first_launch_database()

    try:
        from .storage_migration import migrate_storage
        from .main import app
    except ImportError:
        from backend.storage_migration import migrate_storage
        from backend.main import app

    migrate_storage()
    uvicorn.run(
        app,
        host=os.getenv("HOST", "127.0.0.1"),
        port=int(os.getenv("PORT", "8000")),
        reload=False,
        log_config=None,
        access_log=False,
    )


if __name__ == "__main__":
    main()
