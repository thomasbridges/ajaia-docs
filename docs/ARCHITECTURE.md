# Architecture note

## What I optimized for

The brief rewards a coherent product slice over feature count. I picked the things that make a shared editor *trustworthy* and went deep on them:

1. **Edits never get lost silently.** Autosave, a visible save status, conflict detection, and a warning before closing a tab with unsaved changes.
2. **Access rules you can rely on.** One policy module, enforced on the server for every read and write, and covered by tests.
3. **Formatting survives exactly.** Content is stored as structured editor JSON and validated against the editor's own schema.
4. **Reviewers can try everything in minutes.** One-click demo accounts, seeded documents that cover every role, and a local setup with no database to install.

## System overview

```
Browser                                    Server (Next.js on Vercel, Node runtime)
┌──────────────────────────────┐           ┌───────────────────────────────────────────┐
│ Dashboard (server component) │──RSC─────▶│ requireUser() ─▶ document service         │
│ Editor (Tiptap, client)      │           │                    │                      │
│   └ saveQueue / useAutosave ─┼─PATCH────▶│ /api/documents/[id] ┤  access.ts (policy)  │
│ Share dialog                 │─REST─────▶│ /api/.../shares     ┤  validate-content.ts │
│ Import button                │─multipart▶│ /api/documents/import ─▶ import.ts         │
└──────────────────────────────┘           │                    ▼                      │
                                           │            Drizzle ORM                    │
   lib/editor/extensions.ts  ◀── shared ──▶│     Neon Postgres (prod) │ PGlite (local) │
   (single editor schema)                  └───────────────────────────────────────────┘
```

- **One codebase, one deploy:** Next.js 16 App Router + TypeScript. Server components read through the service directly. Mutations go through small REST route handlers, which are easy to test with curl.
- **Service layer** (`src/server/documents/service.ts`): the only code that touches documents and shares. Every function takes the acting user's id and enforces the policy itself, so no page or route can forget to.
- **Route handlers** are thin: authenticate, parse with Zod, call the service, and map typed errors to `{ error: { code, message } }`.

## Data model

```
users            id, email (unique, lower-cased), name, password_hash
documents        id, owner_id → users, title, content jsonb, version int, timestamps
document_shares  (document_id, user_id) PK, role enum('viewer','editor')
```

Ownership is a column, not a share row. "Owned by me" and "Shared with me" are two simple indexed queries, and an owner can never be downgraded by accident.

## Access model

|        | read | edit | rename | share | delete |
|--------|:---:|:---:|:---:|:---:|:---:|
| owner  | ✓ | ✓ | ✓ | ✓ | ✓ |
| editor | ✓ | ✓ | ✓ |   |   |
| viewer | ✓ |   |   |   |   |

- The policy is pure functions in `access.ts`, unit-tested exhaustively.
- **No access returns 404, not 403**, so document ids can't be probed to see whether they exist. A user who does have access but too low a role gets a 403 with a clear message.
- The UI hides controls a user can't use (no toolbar for viewers, no Share button for non-owners). That's a convenience only; the server decides.
- Auth checks happen in three places:
  - `proxy.ts` (Next 16's replacement for middleware) only redirects requests with no cookie at all to `/login`.
  - Every page calls `requireUser()` and every API route calls `requireApiUser()`. A check in the layout alone wouldn't be enough, because layouts don't re-run on client-side navigation.
  - The service enforces the policy on every operation.
- **Sessions:** an HS256-signed JWT in an httpOnly, SameSite=Lax cookie. The `Secure` flag follows the request protocol, so production-mode e2e works over http://localhost. Passwords are hashed with bcrypt. The login error doesn't say whether the email or the password was wrong.

## Editing, autosave and concurrency

**Storage format.** Content is Tiptap/ProseMirror JSON in a `jsonb` column, not HTML. It round-trips without loss, and it can be **validated on the server**: `Node.fromJSON(schema, content).check()` rejects unknown nodes and invalid nesting. Without that check, one malformed save could break the editor for everyone who opens the document.

**One schema everywhere.** `lib/editor/extensions.ts` is imported by the browser editor *and* by the server's import and validation code.

**Autosave** is a small framework-free queue (`saveQueue.ts`) with unit tests:
- 800 ms debounce, and **only one save in flight at a time**. Edits made during a save are combined into the next one, which uses the version the server just returned. Without this, two overlapping saves would both send the same version and the user would get a conflict with themselves.
- Pending changes are flushed when the tab is hidden and when the editor unmounts. `keepalive` is only used for bodies under 60 KB, because browsers cap keepalive requests at 64 KB. A `beforeunload` prompt covers the rest.
- Network errors retry up to 3 times, then the status shows "Offline", and the edit is kept for the next attempt.
- 403/404/401 responses (access revoked, document deleted, signed out) switch the editor to read-only with an explanation instead of retrying forever.
- On mount, the editor re-fetches the document, because back/forward navigation can restore a stale server render along with a stale version.

**Optimistic concurrency.** A content save runs `UPDATE … SET version = version + 1 WHERE id = $1 AND version = $baseVersion RETURNING version`. If no row comes back, the response is **409**, and the user picks **Load latest (discard mine)** or **Keep mine (overwrite)**. Their local edits stay on screen until they choose.
- I read the result through `RETURNING`, never through `rowCount`. node-postgres and PGlite report affected rows differently, so a `rowCount` check could pass in tests and fail in production.
- **A rename is last-write-wins and doesn't bump the version**, so renaming while typing can't conflict with your own content save.

## File import

```
file ─▶ check extension, size and content ─▶ HTML ─▶ generateJSON(html, editor schema) ─▶ validate ─▶ new document
        (.docx must be a ZIP, text must be UTF-8)    (marked / mammoth / escaped <p>)
```

- **Converting through the editor schema also sanitizes the file.** ProseMirror's parser keeps only nodes and marks the schema defines, so `<script>`, event handlers, iframes, styles, images and tables are dropped. Links are limited to http, https and mailto, so `javascript:` URLs are rejected. Tests cover all of this.
- File contents are checked rather than the browser's MIME type, which is unreliable for `.md`. Old binary `.doc` files get a helpful error.
- Mammoth's style map is extended (`u => u`) so underline survives .docx import. Images are skipped instead of being inlined as megabytes of base64.
- **The 4 MB limit is a deliberate choice.** Vercel rejects request bodies over 4.5 MB before the app runs, so a 5 MB limit would show users a platform error page. The client checks the size first, and the server checks again.
- Import creates a *new* document. That is the clearest product behavior, and it can't damage an existing draft.

## Persistence and environments

- **Production:** Neon Postgres via a `pg` Pool (`max: 3`, using the pooled URL).
  - Migrations run in `vercel-build` over the *unpooled* URL, because PgBouncer doesn't handle DDL well.
  - The seed is **idempotent and non-destructive** (`ON CONFLICT DO NOTHING`, with fixed ids for the seed documents), so redeploys never wipe reviewers' edits.
- **Local and tests:** PGlite, a real Postgres in WASM.
  - `npm install && npm run dev` works with nothing else installed: it migrates and seeds itself on first start.
  - Integration tests use an in-memory instance, so they exercise real SQL (constraints, cascades, `RETURNING`) rather than mocks.
  - Both drivers sit behind the same Drizzle API, and the connection opens lazily so `next build` never touches a database.
- **Cache Components is turned off.** Next 16.4 scaffolds it on by default. Every page here is per-user and dynamic, so it adds complexity without benefit. It would also keep the editor mounted but hidden after navigation (React `<Activity>`), which complicates save-on-leave.

## Scope cuts

| Cut | Why |
|---|---|
| **Real-time co-editing and presence** (Yjs/CRDT) | Needs a stateful WebSocket server, which doesn't fit Vercel's serverless model or a 4–6h timebox. The version check gives correctness now, and Yjs could come later if usage shows people edit at the same time. |
| Comments, suggestions, version history | Each is a feature in its own right. Version history is first on the "next" list. |
| Images and tables | Need upload storage and more editor UI. Imports say clearly that these are dropped. |
| Sign-up, password reset, invite emails, link sharing | Seeded accounts let reviewers test sharing between users without email infrastructure. |
| Rate limiting, audit log, CSRF tokens | Browsers don't send SameSite=Lax cookies on cross-site POST, PATCH or DELETE requests, which covers CSRF for this scope. Login rate limiting is on the next list. |

## Known limitations

- "Keep mine" overwrites the other person's version. With version history (next on the list), that becomes recoverable.
- Shares can only go to existing accounts. There's no pending invite for an unknown email.
- Everyone on the public demo shares the same seeded accounts.
