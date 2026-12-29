import os
import shutil
import tempfile
import zipfile
from datetime import datetime

from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from starlette.background import BackgroundTask
from starlette.concurrency import run_in_threadpool

try:
    from ..services.portable_backup import create_backup, import_backup
    from ..services.excel_data_backup import FILENAME as EXCEL_DATA_FILENAME
    from ..application_settings import get_settings, update_settings
except ImportError:
    from services.portable_backup import create_backup, import_backup
    from services.excel_data_backup import FILENAME as EXCEL_DATA_FILENAME
    from application_settings import get_settings, update_settings


router = APIRouter(prefix="/api/admin", tags=["Administration"])
MAX_BACKUP_IMPORT_BYTES = int(os.getenv("MAX_BACKUP_IMPORT_BYTES", str(1024 * 1024 * 1024)))


class ApplicationSettingsUpdate(BaseModel):
    gemini_model: str | None = Field(default=None, min_length=1, max_length=200)
    gemini_timeout_seconds: int | None = Field(default=None, ge=5, le=300)
    gemini_extraction_timeout_seconds: int | None = Field(default=None, ge=10, le=600)
    gemini_api_key: str | None = Field(default=None, max_length=2048)
    session_max_age_seconds: int | None = Field(default=None, ge=300, le=604800)
    log_level: str | None = Field(default=None, min_length=1, max_length=20)


@router.get("/settings")
async def get_application_settings():
    values = get_settings()
    key = values.get("GEMINI_API_KEY", "")
    values["GEMINI_API_KEY_CONFIGURED"] = bool(key)
    values["GEMINI_API_KEY"] = ""
    return values


@router.put("/settings")
async def set_application_settings(payload: ApplicationSettingsUpdate):
    updates = {}
    if payload.gemini_model is not None:
        updates["GEMINI_MODEL"] = payload.gemini_model
    if payload.gemini_timeout_seconds is not None:
        updates["GEMINI_TIMEOUT_SECONDS"] = str(payload.gemini_timeout_seconds)
    if payload.gemini_extraction_timeout_seconds is not None:
        updates["GEMINI_EXTRACTION_TIMEOUT_SECONDS"] = str(payload.gemini_extraction_timeout_seconds)
    if payload.gemini_api_key is not None:
        updates["GEMINI_API_KEY"] = payload.gemini_api_key
    if payload.session_max_age_seconds is not None:
        updates["SESSION_MAX_AGE_SECONDS"] = str(payload.session_max_age_seconds)
    if payload.log_level is not None:
        level = payload.log_level.upper()
        if level not in {"CRITICAL", "ERROR", "WARNING", "INFO", "DEBUG"}:
            raise HTTPException(status_code=400, detail="Choose a valid log level.")
        updates["LOG_LEVEL"] = level
    update_settings(updates)
    return await get_application_settings()


@router.get("/backup")
async def download_backup():
    temp_dir = tempfile.mkdtemp(prefix="pdi-backup-download-")
    destination = os.path.join(
        temp_dir,
        f"yathi-pdi-backup-{datetime.utcnow().strftime('%Y%m%d-%H%M%S')}.zip",
    )
    try:
        await run_in_threadpool(create_backup, destination)
    except Exception:
        shutil.rmtree(temp_dir, ignore_errors=True)
        raise
    return FileResponse(
        destination,
        filename=os.path.basename(destination),
        media_type="application/zip",
        background=BackgroundTask(shutil.rmtree, temp_dir, ignore_errors=True),
        headers={"Cache-Control": "private, no-store"},
    )


@router.get("/backup/excel")
async def download_excel_data(request: Request):
    temp_dir = tempfile.mkdtemp(prefix="pdi-excel-download-")
    destination = os.path.join(temp_dir, EXCEL_DATA_FILENAME)
    try:
        await run_in_threadpool(request.app.state.excel_data.copy_latest, destination)
    except Exception:
        shutil.rmtree(temp_dir, ignore_errors=True)
        raise
    return FileResponse(
        destination,
        filename=EXCEL_DATA_FILENAME,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        background=BackgroundTask(shutil.rmtree, temp_dir, ignore_errors=True),
        headers={"Cache-Control": "private, no-store"},
    )


@router.post("/import")
async def import_initial_backup(request: Request, file: UploadFile = File(...)):
    if not file.filename or not file.filename.lower().endswith(".zip"):
        raise HTTPException(status_code=400, detail="Choose a PDI backup ZIP file.")
    temp_path = None
    total_bytes = 0
    try:
        with tempfile.NamedTemporaryFile(prefix="pdi-backup-upload-", suffix=".zip", delete=False) as temp:
            temp_path = temp.name
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                total_bytes += len(chunk)
                if total_bytes > MAX_BACKUP_IMPORT_BYTES:
                    raise HTTPException(status_code=413, detail="Backup archive exceeds the import limit.")
                temp.write(chunk)
        def restore():
            with request.app.state.excel_data.lock:
                return import_backup(temp_path)

        try:
            result = await run_in_threadpool(restore)
        except (ValueError, FileNotFoundError, zipfile.BadZipFile) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        return result
    finally:
        await file.close()
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)
