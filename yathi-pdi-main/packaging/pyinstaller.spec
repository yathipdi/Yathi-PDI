# -*- mode: python -*-
from pathlib import Path
from PyInstaller.utils.hooks import collect_data_files, collect_submodules

project_root = Path(SPECPATH).resolve().parent
backend_root = project_root / "backend"
frontend_dist = project_root / "frontend" / "dist"

hiddenimports = []
for package in (
    "backend.routes",
    "backend.services",
    "backend.migrations",
    "backend.migrations.versions",
):
    hiddenimports += collect_submodules(package)

hiddenimports += [
    "uvicorn.logging",
    "uvicorn.loops",
    "uvicorn.loops.auto",
    "uvicorn.protocols",
    "uvicorn.protocols.http",
    "uvicorn.protocols.http.auto",
    "uvicorn.protocols.websockets",
    "uvicorn.protocols.websockets.auto",
    "uvicorn.lifespan",
    "uvicorn.lifespan.on",
    "multipart",
    "argon2",
    "PIL",
    "lxml",
    "lxml.etree",
    "openpyxl",
    "docx",
    "pypdf",
    "reportlab",
]

hiddenimports += collect_submodules("reportlab")
hiddenimports += collect_submodules("PIL")
hiddenimports += collect_submodules("lxml")

datas = [
    (str(backend_root / "templates"), "backend/templates"),
    (str(backend_root / "customer_catalog.json"), "backend"),
]
if frontend_dist.is_dir():
    datas.append((str(frontend_dist), "frontend/dist"))

datas += collect_data_files("reportlab", includes=["fonts/*"])
datas += collect_data_files("docx", includes=["templates/*"])
datas += collect_data_files("PIL", includes=["*.txt"])

a = Analysis(
    [str(backend_root / "desktop_server.py")],
    pathex=[str(project_root)],
    binaries=[],
    datas=datas,
    hiddenimports=hiddenimports,
    hookspath=[],
    hooksconfig={},
    runtime_hooks=[],
    excludes=[
        "pytest",
        "setuptools",
        "pip",
    ],
    noarchive=False,
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="PDIBackend",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=False,
    console=True,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.zipfiles,
    a.datas,
    strip=False,
    upx=False,
    upx_exclude=[],
    name="backend",
)
