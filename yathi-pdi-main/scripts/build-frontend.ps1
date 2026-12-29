$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
$frontend = Join-Path $repoRoot "frontend"
$packageLock = Join-Path $frontend "package-lock.json"

if (-not (Test-Path -LiteralPath $packageLock -PathType Leaf)) {
    throw "frontend\package-lock.json is missing."
}

Push-Location $frontend
try {
    & npm.cmd ci
    if ($LASTEXITCODE -ne 0) { throw "Frontend dependency installation failed." }
    $env:VITE_APP_VERSION = (Get-Content -LiteralPath (Join-Path $repoRoot "package.json") -Raw | ConvertFrom-Json).version
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed." }
}
finally { Pop-Location }

$index = Join-Path $frontend "dist\index.html"
if (-not (Test-Path -LiteralPath $index -PathType Leaf)) {
    throw "Frontend build did not create frontend\dist\index.html."
}
Write-Output "Frontend build complete: $frontend\dist"
