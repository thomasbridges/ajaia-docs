# Ajaia Docs

A lightweight collaborative document editor: create and format documents, import files, and share them with view or edit access.

**Live demo:** https://ajaia-docs-umber-seven.vercel.app (see [Demo accounts](#demo-accounts))

![Editor](docs/screenshots/03-editor.png)

## What's in this build

| Area | What you can do |
|---|---|
| **Documents** | Create, rename (click the title), edit, delete (owner only). Changes **autosave** with a visible status ("Saving…", "All changes saved"). |
| **Rich text** | Bold, italic, underline, Heading 1–3, bulleted and numbered lists, undo/redo. Keyboard shortcuts (⌘/Ctrl+B/I/U) and Markdown shortcuts (`#`, `-`, `1.`) work too. |
| **File import** | Upload **.txt, .md or .docx (max 4 MB file, about 1 MB of text)** to create a new editable document. Headings, bold, italic, underline and lists are kept. Images and tables are not imported. |
| **Sharing** | The owner shares by email as **Viewer** or **Editor**, and can change a role or revoke access at any time. The dashboard separates **My documents** from **Shared with me**. Viewers get a read-only editor. Roles are enforced on the server. |
| **Persistence** | Postgres. Documents are stored as structured editor JSON, so formatting round-trips exactly. |
| **Concurrent edits** | Each document has a version number. If two people save over each other, the second person sees a banner with "Load latest" or "Keep mine". Nothing is lost silently. |

## Demo accounts

All accounts use the password **`demo1234`**. The login page also has one-click sign-in buttons.

| User | Email | What to try |
|---|---|---|
| Alice Johnson | `alice@ajaia.test` | Owns "Welcome to Ajaia Docs" (shared with Bob as **Editor**). Has **view-only** access to Bob's "Q3 planning notes". |
| Bob Martinez | `bob@ajaia.test` | Can edit Alice's welcome doc. Owns "Q3 planning notes". |
| Carol Nguyen | `carol@ajaia.test` | Nothing shared with her. Open a link to Alice's doc and you get a 404. |

**Suggested 2-minute review path:**
1. As Alice, open the welcome doc, format some text, and reload. The formatting is still there.
2. Click **Share**, add `carol@ajaia.test` as **View only**, then sign out.
3. Sign in as Carol. The doc appears under **Shared with me** with a *View only* badge and opens read-only.
4. To see the conflict banner, open the welcome doc as Alice and as Bob in two browsers. Type in one, wait for "All changes saved", then type in the other.

> The live demo is shared by all reviewers, so you may see other people's edits. The seed never overwrites existing data. `npm run db:reset -- --yes` restores a clean demo.

## Run it locally

Requirements: **Node.js 20.9+** (developed on Node 22/25). **No database or accounts needed.**

```bash
npm install
npm run dev
# open http://localhost:3000 and sign in as Alice
```

Without `DATABASE_URL`, the app uses **PGlite**, a real Postgres compiled to WASM that stores its data in `./.data/pglite`. On first start it creates the tables and seeds the demo accounts. Delete `./.data` to start fresh.

To use your own Postgres instead, set `DATABASE_URL` (see `.env.example`), then run `npm run db:migrate && npm run db:seed`.

### Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server on :3000 |
| `npm test` | Unit and integration tests (Vitest; integration tests run against in-memory Postgres) |
| `npm run test:e2e` | Playwright end-to-end test against a production build (first run: `npx playwright install chromium`) |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript |
| `npm run db:generate` | Generate a SQL migration from `src/server/db/schema.ts` |
| `npm run db:migrate` / `db:seed` / `db:reset -- --yes` | Apply migrations / seed demo data (idempotent) / wipe and re-seed |

Local PGlite allows one process at a time. Stop `npm run dev` before running `db:seed` or `db:reset` locally (dev already seeds itself).

## Tests

- **`tests/unit/access.test.ts`:** the full role × action permission matrix.
- **`tests/unit/import.test.ts`:** .md, .txt and .docx convert with structure intact. Scripts, `javascript:` links and event handlers are stripped. Bad files are rejected with clear errors.
- **`tests/unit/save-queue.test.ts`:** autosave keeps one save in flight, combines pending edits, chains versions, pauses on conflict, retries when offline, and stops when access is revoked.
- **`tests/integration/documents.test.ts`:** the service layer on real Postgres:
  - A user with no access gets a 404. A viewer who tries to write gets a 403.
  - Role upgrade, revoke, and cascade delete all work.
  - A stale version gets a 409, and a rename doesn't bump the version.
  - Content that doesn't match the editor schema is rejected.
- **`e2e/core-flow.spec.ts`:**
  - Alice creates and formats a document, reloads, and it persists. She shares it view-only with Bob.
  - Bob sees it under "Shared with me", read-only.
  - Carol gets a 404.

CI (GitHub Actions) runs lint, typecheck, Vitest, and then Playwright against a production build.

## Deployment (Vercel + Neon, both free tiers)

1. Import the GitHub repo into Vercel.
2. **Storage → Neon → Create** (or `vercel integration add neon`). This sets `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.
3. Add `SESSION_SECRET` (from `openssl rand -base64 32`) under Environment Variables.
4. Deploy. The `vercel-build` script applies migrations over the unpooled connection, runs the idempotent seed, then builds.

The live demo's Vercel project is connected to this repo, so every push to `main` deploys to production automatically. Neon is connected to the Production and Development environments only. Preview deployments (other branches and PRs) have no database, so their builds fail on purpose instead of touching production data. To enable previews, connect Neon to the Preview environment, which gives each preview its own database branch.

## Project structure

```
src/
  app/                    Next.js App Router: pages + thin API route handlers
    (app)/page.tsx          dashboard (My documents / Shared with me)
    (app)/docs/[id]/        editor page, 404 and error states
    login/                  sign-in with demo accounts
    api/                    auth, documents, import, shares
  components/editor/      Tiptap editor, toolbar, autosave (saveQueue.ts + useAutosave.ts)
  lib/editor/extensions.ts  the ONE editor schema, shared by browser and server
  server/
    auth/session.ts         signed-cookie sessions
    db/                     Drizzle schema, client (Neon or PGlite), seed
    documents/              service (all reads/writes), access policy, import, validation
drizzle/                  SQL migrations
tests/  e2e/              Vitest and Playwright
docs/                     architecture note, AI workflow note, screenshots
```

## Status

**Working:** everything in the table at the top. That includes autosave with conflict detection, role-based sharing enforced on the server, file import, tests, CI and deployment.

**Deliberately not built (see [ARCHITECTURE.md](docs/ARCHITECTURE.md#scope-cuts)):** real-time co-editing and presence, comments, version history, export, images and tables, sign-up and password reset, link sharing.

**Next 2–4 hours:**
1. **Version history:** a snapshot on each save, plus "restore". This also turns "Keep mine" into a non-destructive action.
2. **Export to Markdown/PDF:** the editor JSON makes Markdown export straightforward.
3. **Login rate limiting and an audit log** for share changes.
4. **Real-time collaboration** (Yjs plus a WebSocket host) if usage shows people edit at the same time. The version check stays as a safety net either way.

## More

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): what I prioritized and why
- [docs/AI_WORKFLOW.md](docs/AI_WORKFLOW.md): how AI tools were used and checked
- [SUBMISSION.md](SUBMISSION.md): exactly what's included
