#!/bin/sh
# Verify gate for unattended Claude Code runs; enabled only when BOT_RUN=1.
# Runs typecheck, lint (which includes the house lint pack, with its per-file baseline), unit tests and
# knip (only NEW unused files, exports or dependencies fail, see knip-baseline.json); exit 2 keeps the session going until they pass.
[ "$BOT_RUN" = "1" ] || exit 0
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
{ pnpm -s typecheck && pnpm -s lint && pnpm -s test && pnpm -s knip; } 1>&2 || exit 2
