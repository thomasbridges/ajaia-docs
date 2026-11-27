# Submission: Ajaia Docs

**Author:** Thomas Bridges

| | |
|---|---|
| **Live app** | https://ajaia-docs-umber-seven.vercel.app |
| **Source repository** | https://github.com/thomasbridges/ajaia-docs |
| **Walkthrough video** | link in `VIDEO_URL.txt` |
| **Demo accounts** | `alice@ajaia.test`, `bob@ajaia.test`, `carol@ajaia.test`, all with password **`demo1234`** (one-click buttons on the login page) |

## What's in this folder

| Item | Contents |
|---|---|
| `README.md` | Features, demo accounts, a 2-minute review path, local setup and run instructions, scripts, tests, deployment, and working / incomplete / next steps |
| `ARCHITECTURE.md` | Architecture note: priorities, data and access model, autosave and concurrency, import pipeline, scope cuts and tradeoffs |
| `AI_WORKFLOW.md` | AI workflow note: tools used, where AI helped, what was changed or rejected, how correctness was verified |
| `SUBMISSION.md` | This file |
| `LIVE_URL.txt` | Live app link and demo accounts |
| `VIDEO_URL.txt` | Walkthrough video link |
| `screenshots/` | 8 screenshots: login, dashboard, editor, share dialog, view-only mode, conflict banner, 404 for users without access, mobile |
| `source/ajaia-docs/` | Complete source code, the same as the GitHub repository (browsable) |
| `source/ajaia-docs.zip` | The same source code as a single download |

The source includes the app (`src/`), SQL migrations (`drizzle/`), tests (`tests/`, `e2e/`), database scripts (`scripts/`), CI (`.github/workflows/ci.yml`) and configuration. The README and notes above also live in the source, at the root and in `docs/`. `node_modules/`, build output and the local database are not included; `npm install` restores them.

## Testing the sharing flows

| Account | Set up so that… |
|---|---|
| Alice (`alice@ajaia.test`) | She owns "Welcome to Ajaia Docs" (shared with Bob as **Editor**) and has **view-only** access to Bob's "Q3 planning notes" |
| Bob (`bob@ajaia.test`) | He can edit Alice's welcome doc and owns "Q3 planning notes" |
| Carol (`carol@ajaia.test`) | Nothing is shared with her, so opening Alice's doc shows a 404 |

Password for all three: `demo1234`.

## Running locally

```bash
cd source/ajaia-docs
npm install
npm run dev     # http://localhost:3000, no database or accounts needed
npm test        # unit + integration tests
```

Requires Node.js 20.9 or newer. Details are in `README.md`.

## Status

**Working:**
- Create, rename, edit and delete documents, with rich text (bold, italic, underline, H1–H3, lists) and autosave.
- Import from .txt, .md or .docx into a new editable document.
- Owner/editor/viewer sharing, enforced on the server, with separate "My documents" and "Shared with me" sections.
- Postgres persistence, and conflict detection for concurrent edits.
- Validation and friendly error states, automated tests (unit, integration, end-to-end), CI, and a live deployment.
- Stretch feature: role-based sharing permissions (Viewer vs Editor).

**Incomplete / not built (deliberate scope cuts, explained in the architecture note):** real-time co-editing and presence, comments, version history, export, images and tables, sign-up and password reset.

**Next 2–4 hours:** version history with restore, Markdown/PDF export, login rate limiting and a sharing audit log, then real-time collaboration if usage calls for it.
