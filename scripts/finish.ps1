# Run from the repo root in PowerShell: .\scripts\finish.ps1
# Installs, runs the unit tests and the devnet guard checks, builds the page and publishes it to production.
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
Write-Host "1/4 install" -ForegroundColor Cyan
npm install
Write-Host "2/4 unit tests" -ForegroundColor Cyan
npm test
Write-Host "3/4 devnet guard checks (needs writer\.keys\authority.json with devnet SOL)" -ForegroundColor Cyan
npm run e2e -w writer
Write-Host "4/4 build and publish the page" -ForegroundColor Cyan
npm run build -w web
npx wrangler pages deploy web\dist --project-name rugtraak-registry --branch main --commit-dirty=true
Write-Host "Done. Open https://rugtraak-registry.pages.dev" -ForegroundColor Green
