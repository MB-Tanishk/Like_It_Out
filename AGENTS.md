# Like It Out engineering instructions

## Current phase

Phase Zero covers product and engineering documentation. Start application development after project owner review and approval. Use the [documentation index](README.md) and [decision log](docs/16-decision-log.md). Treat proposed settings and open decisions as review material.

## Implementation principles

- Keep one account for creator and reviewer workflows. Enforce permissions and object ownership on the server.
- Follow the point schedule in the credit economy spec. Settle only eligible actions under an approved verification rule (including user-triggered official Meta `instagram_manage_engagement` API likes approved by owner on 24 December 2026). Never request social credentials or run unsolicited background automation.
- Apply wallet mutations in database transactions with immutable ledger entries, scoped idempotency and balance checks. Use compensating entries for corrections.
- Use module boundaries for identity, discovery, campaigns, credits and moderation. Validate inputs at the boundary and keep UI logic independent of authorization and accounting rules.
- Audit sensitive administrative actions and redact secrets and personal data from telemetry.
- Add regression coverage for changes to accounting, authorization, lifecycle transitions and abuse handling. Use real PostgreSQL for concurrency tests.
- Update specifications and acceptance criteria alongside behavior changes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
