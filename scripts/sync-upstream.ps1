# Pull the latest upstream main into this English fork.
#   main -> fast-forward mirror of upstream/main (pushed to origin)
#   en   -> merged with upstream/main, checked, then pushed to origin
# Usage: .\scripts\sync-upstream.ps1 [-NoPush] [-SkipTests]
[CmdletBinding()]
param(
  [switch]$NoPush,
  [switch]$SkipTests
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Write-Step([string]$Message) {
  Write-Host ""
  Write-Host "==> $Message"
}

function Fail([string]$Message) {
  Write-Host "[sync-upstream] ERROR: $Message" -ForegroundColor Red
  exit 1
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Fail "git was not found on PATH" }

git rev-parse --is-inside-work-tree *> $null
if ($LASTEXITCODE -ne 0) { Fail "not a git checkout: $Root" }

git remote get-url upstream *> $null
if ($LASTEXITCODE -ne 0) { Fail "remote 'upstream' is not configured. Run: git remote add upstream https://github.com/Minglink/dsh-infinite-gen-n.git" }

git remote get-url origin *> $null
if ($LASTEXITCODE -ne 0) { Fail "remote 'origin' is not configured" }

$dirty = @(git status --porcelain)
if ($LASTEXITCODE -ne 0) { Fail "git status failed" }
if ($dirty.Count -gt 0) { Fail "working tree is not clean; commit or stash your changes first" }

Write-Step "Fetching upstream (tags included)"
git fetch upstream --tags --prune --force
if ($LASTEXITCODE -ne 0) { Fail "git fetch upstream failed" }

git rev-parse --verify --quiet refs/remotes/upstream/main *> $null
if ($LASTEXITCODE -ne 0) { Fail "upstream/main does not exist after fetch" }
$short = git rev-parse --short upstream/main
Write-Host "upstream/main is at $short"

Write-Step "Updating local main (fast-forward only)"
git switch main
if ($LASTEXITCODE -ne 0) { Fail "could not switch to main" }
git merge --ff-only upstream/main
if ($LASTEXITCODE -ne 0) { Fail "local main has diverged from upstream/main. Reset it with: git switch main; git reset --hard upstream/main" }

if (-not $NoPush) {
  Write-Step "Pushing main mirror to origin"
  git push origin main
  if ($LASTEXITCODE -ne 0) { Fail "git push origin main failed" }
} else {
  Write-Step "Skipping push of main (-NoPush)"
}

Write-Step "Merging upstream/main into en"
git switch en
if ($LASTEXITCODE -ne 0) { Fail "local branch 'en' is missing" }
git merge --no-edit upstream/main
if ($LASTEXITCODE -ne 0) {
  $conflicts = @(git diff --name-only --diff-filter=U)
  if ($conflicts.Count -eq 0) { Fail "git merge upstream/main failed for a reason other than conflicts" }
  Write-Host ""
  Write-Host "Conflicts stopped the sync. Files needing attention:"
  foreach ($f in $conflicts) { Write-Host "  - $f" }
  Write-Host ""
  Write-Host "Resolve the conflicts (keep the English strings, take upstream's new logic), then:"
  Write-Host "  git add -A; git commit --no-edit"
  Write-Host "  node scripts/check-english-ui.mjs"
  Write-Host "  node --test test/*.test.mjs"
  Write-Host "  git push origin en"
  exit 1
}

if (-not $SkipTests) {
  Write-Step "Running the English UI guard and test suite"
  node scripts/check-english-ui.mjs
  if ($LASTEXITCODE -ne 0) { Fail "English UI guard failed; fix before pushing en" }
  $tests = @(Get-ChildItem -Path (Join-Path $Root "test") -Filter "*.test.mjs" | ForEach-Object { $_.FullName })
  node --test $tests
  if ($LASTEXITCODE -ne 0) { Fail "test suite failed; fix before pushing en" }
} else {
  Write-Step "Skipping checks (-SkipTests)"
}

if (-not $NoPush) {
  Write-Step "Pushing en to origin"
  git push origin en
  if ($LASTEXITCODE -ne 0) { Fail "git push origin en failed" }
} else {
  Write-Step "Skipping push of en (-NoPush)"
}

Write-Step "Done. main mirrors upstream/main and en is up to date with upstream."
