<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Noise data

Before touching DEFRA noise tiles, `/api/noise/point`, the report tab or map loading, read `doc/noise-data/DESIGN.md`. Its principles are fixed: treat bug reports as implementation detail, not a reason to change a principle, and log them in `doc/noise-data/COMPLAINTS.md`.

Undo your own edits by editing the file back or with `git revert`, never `git checkout --`, `git restore` or `git reset`. Scratch files go in `_agent/`, never `/tmp`.
