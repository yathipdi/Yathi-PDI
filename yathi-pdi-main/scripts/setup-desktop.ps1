$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
$backendVenv = Join-Path $repoRoot "backend\.venv"
$python = Join-Path $backendVenv "Scripts\python.exe"

$pyLauncher = Get-Command "py.exe" -ErrorAction SilentlyContinue
$python312 = $null
if ($pyLauncher) {
    $python312 = (& py.exe -3.12 -c "import sys; print(sys.executable)" 2>$null).Trim()
}
if (-not $python312) {
    $python312 = (& python.exe -c "import sys; print(sys.executable)" 2>$null).Trim()
}
if (-not $python312) {
    throw "Python 3.12 is required. Install Python 3.12 or add 'py' to PATH."
}

& $python312 -c "import sys; raise SystemExit(0 if sys.version_info[:2]==(3,12) else 1)" 2>$null
if ($LASTEXITCODE -ne 0) {
    throw "Python 3.12 is required. Install Python 3.12 or add 'py' to PATH."
}

if (-not (Test-Path -LiteralPath $python -PathType Leaf)) {
    & $python312 -m venv $backendVenv
    if ($LASTEXITCODE -ne 0) { throw "Could not create backend\.venv." }
}

& $python -m pip install --upgrade pip
if ($LASTEXITCODE -ne 0) { throw "Could not upgrade pip." }
& $python -m pip install -r (Join-Path $repoRoot "backend\requirements-dev.lock")
if ($LASTEXITCODE -ne 0) { throw "Could not install backend dependencies." }

Push-Location $repoRoot
try {
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw "Could not install root Node dependencies." }
    Push-Location (Join-Path $repoRoot "frontend")
    try {
        & npm.cmd ci
        if ($LASTEXITCODE -ne 0) { throw "Could not install frontend dependencies." }
    }
    finally { Pop-Location }

    if (Test-Path -LiteralPath "node_modules\electron\install.js") {
        & node.exe "node_modules\electron\install.js"
        if ($LASTEXITCODE -ne 0) { throw "Could not install the Electron runtime." }
    }
}
finally { Pop-Location }

Write-Output "Desktop build dependencies are ready."
