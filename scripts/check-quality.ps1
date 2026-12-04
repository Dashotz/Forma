# Forma Automated Quality & Modularity Check (Windows PowerShell)
# Runs: File-size audit, TypeScript check, Vitest frontend tests, Rust clippy, and Rust workspace tests.

$ErrorActionPreference = "Stop"
$env:Path = "$env:USERPROFILE\.cargo\bin;$env:Path"

Write-Host "`n=== 1. File-Size Modularity Audit (Warn > 300, Fail > 500) ===" -ForegroundColor Cyan
$oversized = @()
$review = @()
Get-ChildItem -Path "crates","src-tauri\src","src" -Recurse -Include *.rs,*.ts,*.tsx | ForEach-Object {
    $lines = (Get-Content $_.FullName).Count
    $rel = $_.FullName.Replace((Get-Location).Path + "\", "")
    if ($lines -gt 500) {
        $oversized += "$lines lines - $rel"
    } elseif ($lines -gt 300) {
        $review += "$lines lines - $rel"
    }
}
if ($review.Count -gt 0) {
    Write-Host "Review threshold (301-500 lines):" -ForegroundColor Yellow
    $review | ForEach-Object { Write-Host "  $_" -ForegroundColor Yellow }
}
if ($oversized.Count -gt 0) {
    Write-Host "ERROR: Files exceeding 500-line modularity limit:" -ForegroundColor Red
    $oversized | ForEach-Object { Write-Host "  $_" -ForegroundColor Red }
    exit 1
}
Write-Host "File-size audit passed (0 files > 500 lines)." -ForegroundColor Green

Write-Host "`n=== 2. TypeScript Type Check ===" -ForegroundColor Cyan
npx.cmd tsc --noEmit
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`n=== 3. Frontend Unit Tests (Vitest) ===" -ForegroundColor Cyan
npm.cmd test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`n=== 4. Rust Formatting & Clippy Lint (-D warnings) ===" -ForegroundColor Cyan
cargo fmt --all --check
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
cargo clippy --workspace --all-targets -- -D warnings
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`n=== 5. Rust Workspace Tests ===" -ForegroundColor Cyan
cargo test --workspace
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host "`nAll Forma quality checks passed!" -ForegroundColor Green

