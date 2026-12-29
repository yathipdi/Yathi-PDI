$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..")).Path
$targets = @(
    (Join-Path $repoRoot "frontend\dist"),
    (Join-Path $repoRoot "release"),
    (Join-Path $repoRoot "dist"),
    (Join-Path $repoRoot "build\pyinstaller")
)

foreach ($target in $targets) {
    if (Test-Path -LiteralPath $target) {
        Remove-Item -LiteralPath $target -Recurse -Force
    }
}
Write-Output "Desktop build outputs cleaned."
