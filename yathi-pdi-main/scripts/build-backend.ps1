$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
$python = Join-Path $repoRoot "backend\.venv\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $python -PathType Leaf)) {
    throw "backend\.venv is missing. Run scripts\setup-desktop.ps1 first."
}

$index = Join-Path $repoRoot "frontend\dist\index.html"
if (-not (Test-Path -LiteralPath $index -PathType Leaf)) {
    & (Join-Path $PSScriptRoot "build-frontend.ps1")
}

Push-Location $repoRoot
try {
    & $python -m PyInstaller --clean --noconfirm --distpath release --workpath build\pyinstaller packaging\pyinstaller.spec
    if ($LASTEXITCODE -ne 0) { throw "PyInstaller backend packaging failed." }
}
finally { Pop-Location }

$backendExe = Join-Path $repoRoot "release\backend\PDIBackend.exe"
if (-not (Test-Path -LiteralPath $backendExe -PathType Leaf)) {
    throw "Packaged backend executable is missing: $backendExe"
}
Write-Output "Backend package complete: $backendExe"
