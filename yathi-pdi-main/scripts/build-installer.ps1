$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path

foreach ($command in @("node.exe", "npm.cmd", "py.exe")) {
    if (-not (Get-Command $command -ErrorAction SilentlyContinue)) {
        throw "Required command is missing: $command"
    }
}

& (Join-Path $PSScriptRoot "setup-desktop.ps1")
& (Join-Path $PSScriptRoot "build-frontend.ps1")
& (Join-Path $PSScriptRoot "build-backend.ps1")

$python = Join-Path $repoRoot "backend\.venv\Scripts\python.exe"
Push-Location $repoRoot
try {
    & $python -m unittest discover -s backend\tests -v
    if ($LASTEXITCODE -ne 0) { throw "Backend tests failed." }
}
finally { Pop-Location }

$iconSource = Join-Path $repoRoot "frontend\public\icons\pdi-icon-512.png"
$iconOutput = Join-Path $repoRoot "build\icon.ico"
New-Item -ItemType Directory -Path (Join-Path $repoRoot "build") -Force | Out-Null
& $python -c "from PIL import Image; source=r'$iconSource'; target=r'$iconOutput'; Image.open(source).save(target, format='ICO', sizes=[(256,256),(128,128),(64,64),(48,48),(32,32),(16,16)])"
if ($LASTEXITCODE -ne 0) { throw "Could not generate build\icon.ico." }

Push-Location $repoRoot
try {
    & npx.cmd electron-builder --win nsis --x64
    if ($LASTEXITCODE -ne 0) { throw "NSIS installer build failed." }
}
finally { Pop-Location }

$installer = Join-Path $repoRoot "dist\YathiPDI-Setup.exe"
if (-not (Test-Path -LiteralPath $installer -PathType Leaf)) {
    throw "Installer was not generated: $installer"
}
Write-Output "Installer ready:"
Write-Output $installer
