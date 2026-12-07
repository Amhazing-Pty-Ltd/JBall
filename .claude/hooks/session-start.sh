#!/bin/bash
# SessionStart hook (from md-claude templates/hooks/session-start-node.sh).
# 1. Installs npm dependencies if missing.
# 2. If the session branch is behind origin/dev (the harness sometimes cuts
#    session branches from main), rebases it onto origin/dev.
# Resolves the project from this script's own location, because in a
# multi-repo session $CLAUDE_PROJECT_DIR is the parent of the clones.

cd "$(dirname "${BASH_SOURCE[0]}")/../.." 2>/dev/null || exit 0

{ [ -d node_modules/vite ] || npm install --no-audit --no-fund; } >/dev/null 2>&1 || true

br=$(git symbolic-ref --short HEAD 2>/dev/null) || exit 0
case "$br" in dev|main) exit 0;; esac
git diff --quiet && git diff --cached --quiet || exit 0
git fetch origin dev >/dev/null 2>&1 || exit 0
git rev-parse --verify origin/dev >/dev/null 2>&1 || exit 0
if ! git merge-base --is-ancestor origin/dev HEAD 2>/dev/null; then
  if git rebase origin/dev >/dev/null 2>&1; then
    echo "[session-start] Rebased $br onto origin/dev; push with --force-with-lease before integrating."
  else
    git rebase --abort >/dev/null 2>&1
    echo "[session-start] $br is behind origin/dev and the rebase hit conflicts; rebase by hand."
  fi
fi
exit 0
