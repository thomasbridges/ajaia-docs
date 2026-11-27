# Submission: Ajaia Docs

**Author:** Thomas Bridges

| | |
|---|---|
| **Live app** | https://ajaia-docs-umber-seven.vercel.app |
| **Source** | https://github.com/thomasbridges/ajaia-docs (the same code is in this folder) |
| **Walkthrough video** | see `VIDEO_URL.txt` |
| **Demo accounts** | `alice@ajaia.test`, `bob@ajaia.test`, `carol@ajaia.test`, all with password **`demo1234`** (one-click buttons on the login page) |

## What's included

| Path | Contents |
|---|---|
| `README.md` | Features, demo accounts, a suggested review path, local setup, scripts, tests, deployment, status and next steps |
| `docs/ARCHITECTURE.md` | Architecture note: priorities, data and access model, autosave and concurrency, import pipeline, scope cuts |
| `docs/AI_WORKFLOW.md` | AI workflow note: tools, where AI helped, what was changed or rejected, how it was verified |
| `SUBMISSION.md` | This file |
| `VIDEO_URL.txt` | Link to the walkthrough video |
| `docs/screenshots/` | 8 screenshots: login, dashboard, editor, share dialog, view-only, conflict banner, 404, mobile |
| `src/` | Application source (Next.js 16, TypeScript, Tiptap 3, Drizzle) |
| `drizzle/` | SQL migrations |
| `tests/`, `e2e/` | Vitest unit and integration tests, Playwright end-to-end test |
| `scripts/` | Database migrate, seed and reset scripts |
| `.github/workflows/ci.yml` | CI: lint, typecheck, Vitest, Playwright |
| `package.json`, `package-lock.json`, configs | Build, test and tooling configuration |

`node_modules/`, `.next/` and the local database (`.data/`) are not included. `npm install` restores them.

## Running locally

```bash
npm install
npm run dev     # http://localhost:3000, no database or accounts needed
npm test        # unit + integration tests
```

## Status

**Working:**
- Create, rename, edit and delete documents, with rich text (bold, italic, underline, H1–H3, lists) and autosave.
- Import from .txt, .md or .docx into a new document.
- Owner/editor/viewer sharing, enforced on the server, with separate "My documents" and "Shared with me" sections.
- Postgres persistence and conflict detection for concurrent edits.
- Validation and error states, automated tests, CI, and a live deployment.
- Stretch feature: role-based sharing permissions (Viewer vs Editor).

**Not included (deliberate scope cuts, explained in the architecture note):** real-time co-editing and presence, comments, version history, export, images and tables, sign-up and password reset.

**Next 2–4 hours:** version history with restore, Markdown/PDF export, login rate limiting and a sharing audit log, then real-time collaboration if usage calls for it.
