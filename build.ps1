# Build gzgc: make with retry, fix integrity label, smoke test.
# WARNING: run from the project root. Every step here is required --
# skipping the integrity fix produces an exe that silently refuses to start.

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

if (-not (Test-Path 'package.json')) { throw 'Run this from the project root (package.json not found).' }

$version = (Get-Content 'package.json' -Raw | ConvertFrom-Json).version
Write-Host "Building gzgc v$version" -ForegroundColor Cyan

# 1. Clean previous output (retry: files may still be held briefly)
Get-CimInstance Win32_Process -Filter "Name='gzgc.exe'" -ErrorAction SilentlyContinue |
    ForEach-Object { taskkill /PID $_.ProcessId /T /F 2>&1 | Out-Null }
$clean = $false
for ($i = 1; $i -le 6; $i++) {
    Remove-Item 'out' -Recurse -Force -ErrorAction SilentlyContinue
    if (-not (Test-Path 'out')) { $clean = $true; break }
    Start-Sleep -Seconds 2
}
if (-not $clean) { throw 'Cannot remove out\ -- a gzgc.exe or indexer is holding it. Close the app and retry.' }

# 2. make, retry on the packager EPERM race
# Run npm through cmd so its stderr warnings do not trip ErrorActionPreference.
$log = Join-Path $env:TEMP 'gzgc-build.log'
$ok = $false
for ($i = 1; $i -le 6; $i++) {
    Remove-Item "$env:TEMP\electron-packager" -Recurse -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
    cmd /c "npm run make > `"$log`" 2>&1"
    if (Test-Path 'out\make\squirrel.windows\x64') { $ok = $true; break }
    Write-Host "  attempt $i failed (exit $LASTEXITCODE), retrying..." -ForegroundColor Yellow
}
if (-not $ok) {
    Get-Content $log -Tail 15 -ErrorAction SilentlyContinue
    throw "Packaging failed after 6 attempts. Full log: $log"
}

# 3. Fix the integrity label -- required, or the exe dies with 0x80000003
icacls 'out\gzgc-win32-x64' /setintegritylevel Medium /T | Out-Null
icacls 'out\make' /setintegritylevel Medium /T | Out-Null

$label = (icacls 'out\gzgc-win32-x64\gzgc.exe' | Select-String 'Mandatory Label').ToString()
if ($label -notmatch 'Medium Mandatory Level') { throw "Integrity label not fixed: $label" }

# 4. Smoke test: start, confirm a window appears, then stop it
$exe = (Resolve-Path 'out\gzgc-win32-x64\gzgc.exe').Path
$proc = Start-Process -FilePath $exe -PassThru
Start-Sleep -Seconds 10
$running = Get-Process -Id $proc.Id -ErrorAction SilentlyContinue
if ($running -and $running.MainWindowTitle) {
    Write-Host "Smoke test passed: window '$($running.MainWindowTitle)'" -ForegroundColor Green
} else {
    Stop-Process -Name 'gzgc' -Force -ErrorAction SilentlyContinue
    throw "Smoke test failed: process exited with code $($proc.ExitCode). Check the integrity label first."
}
Stop-Process -Name 'gzgc' -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 1

# 5. Report artifacts
Write-Host ''
Get-ChildItem 'out\make\squirrel.windows\x64' | Select-Object Name, @{n = 'MB'; e = { [math]::Round($_.Length / 1MB, 1) } } | Format-Table -AutoSize
Write-Host "Done. Next: publish-release.js (needs GITHUB_TOKEN)." -ForegroundColor Cyan
