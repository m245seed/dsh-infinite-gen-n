#!/usr/bin/env bash
# Pull the latest upstream main into this English fork.
#   main -> fast-forward mirror of upstream/main (pushed to origin)
#   en   -> merged with upstream/main, checked, then pushed to origin
# Usage: scripts/sync-upstream.sh [--no-push] [--skip-tests]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

PUSH=1
RUN_TESTS=1
for arg in "$@"; do
  case "$arg" in
    --no-push) PUSH=0 ;;
    --skip-tests) RUN_TESTS=0 ;;
    -h|--help)
      echo "Usage: scripts/sync-upstream.sh [--no-push] [--skip-tests]"
      echo "  --no-push     fetch and merge locally, but do not push main/en to origin"
      echo "  --skip-tests  skip the English UI guard and node test suite before pushing en"
      exit 0
      ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done

say()  { printf '\n==> %s\n' "$*"; }
fail() { printf '[sync-upstream] ERROR: %s\n' "$*" >&2; exit 1; }

command -v git >/dev/null 2>&1 || fail "git was not found on PATH"
git rev-parse --is-inside-work-tree >/dev/null 2>&1 || fail "not a git checkout: $ROOT"
git remote get-url upstream >/dev/null 2>&1 || fail "remote 'upstream' is not configured. Run: git remote add upstream https://github.com/Minglink/dsh-infinite-gen-n.git"
git remote get-url origin >/dev/null 2>&1 || fail "remote 'origin' is not configured"
[ -z "$(git status --porcelain)" ] || fail "working tree is not clean; commit or stash your changes first"

say "Fetching upstream (tags included)"
git fetch upstream --tags --prune --force || fail "git fetch upstream failed"
git rev-parse --verify --quiet refs/remotes/upstream/main >/dev/null || fail "upstream/main does not exist after fetch"
echo "upstream/main is at $(git rev-parse --short upstream/main)"

say "Updating local main (fast-forward only)"
git switch main || fail "could not switch to main"
if ! git merge --ff-only upstream/main; then
  fail "local main has diverged from upstream/main. Reset it with: git switch main && git reset --hard upstream/main"
fi
if [ "$PUSH" = 1 ]; then
  say "Pushing main mirror to origin"
  git push origin main || fail "git push origin main failed"
else
  say "Skipping push of main (--no-push)"
fi

say "Merging upstream/main into en"
git switch en || fail "local branch 'en' is missing"
if ! git merge --no-edit upstream/main; then
  echo
  conflicts="$(git diff --name-only --diff-filter=U || true)"
  if [ -z "$conflicts" ]; then
    fail "git merge upstream/main failed for a reason other than conflicts"
  fi
  echo "Conflicts stopped the sync. Files needing attention:"
  printf '%s\n' "$conflicts" | sed 's/^/  - /'
  cat <<'EOM'

Resolve the conflicts (keep the English strings, take upstream's new logic), then:
  git add -A && git commit --no-edit
  node scripts/check-english-ui.mjs
  node --test test/*.test.mjs
  git push origin en
EOM
  exit 1
fi

if [ "$RUN_TESTS" = 1 ]; then
  say "Running the English UI guard and test suite"
  node scripts/check-english-ui.mjs || fail "English UI guard failed; fix before pushing en"
  node --test test/*.test.mjs || fail "test suite failed; fix before pushing en"
else
  say "Skipping checks (--skip-tests)"
fi

if [ "$PUSH" = 1 ]; then
  say "Pushing en to origin"
  git push origin en || fail "git push origin en failed"
else
  say "Skipping push of en (--no-push)"
fi

say "Done. main mirrors upstream/main and en is up to date with upstream."
