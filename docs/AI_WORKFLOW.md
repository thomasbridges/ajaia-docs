# AI workflow note

## Tools used

- **Claude Code** (Anthropic's CLI agent, running Claude Opus) was the main tool. It researched current library versions, drafted the plan, wrote most of the code, tests and docs, and ran the test suites, the dev server and a headless browser.
- **A second Claude Code agent** reviewed the plan independently before any code existed. I gave it the plan and the constraints, not my conclusions, so it would read the plan fresh rather than confirm my view.
- **Playwright and Vitest** gave the AI-written code an objective pass/fail signal. Most of the corrections below came from them.

The product decisions were made by a person, before any code was written: scope, which stretch feature to build, the auth approach, and the deploy target. The AI suggested options with tradeoffs, and a person picked.

## Where AI materially sped things up

- **Research on current versions.** Next.js 16.4, Tiptap 3, Drizzle and the Neon/Vercel integration all have recent breaking changes (`middleware.ts` became `proxy.ts`, async `cookies()`, StarterKit now bundles Underline and Link, `@tiptap/html/server` needs happy-dom). The agent checked the docs shipped inside `node_modules` instead of relying on memory.
- **Boilerplate:** the schema, migrations, route handlers, Zod schemas and Tailwind UI. That's hours of typing reduced to reviewing diffs.
- **Test scaffolding:** the role × action matrix, the integration tests on real Postgres, and the Playwright flow, including a generated `.docx` fixture so no binary file is committed.
- **The docs**, drafted from the actual code and then edited.

## What I changed or rejected

These are concrete cases from this build, not hypotheticals.

**From the independent plan review** (24 findings, all applied before coding):
- **Autosave would have caused self-inflicted conflicts.** The first design allowed two overlapping saves with the same `baseVersion`, so a fast typist would get a 409 against their own edit. I replaced it with a single-flight queue that combines edits and adopts the returned version. This is the most important unit test.
- **Driver mismatch:** detecting stale writes via `rowCount` works on node-postgres but not on PGlite (which uses `affectedRows`), so tests would pass and production would fail. I switched to `UPDATE … RETURNING`.
- **Vercel's 4.5 MB body limit:** the planned 5 MB upload cap could never be reached, and users would see a platform error page instead. I lowered the cap to 4 MB and added a client-side pre-check.
- **The seed overwrote data on redeploy.** I made it `ON CONFLICT DO NOTHING` with fixed seed ids.
- **An auth check in the layout only:** layouts don't re-run on client navigation, so every page and route now checks the session itself.
- **The `keepalive` 64 KB cap**, and **stale content after back/forward navigation** (fixed by re-fetching on mount).

**Caught by testing the running app:**
- **A spurious-save bug.** Tiptap's `setEditable()` emits an `update` event by default. The AI-written editor therefore saved an unchanged document every time it opened, which bumped the version and gave the next real editor a false "someone else saved" conflict. The Playwright two-user conflict flow exposed it. The fix has two guards: `setEditable(x, false)`, and only saving transactions with `docChanged`.
- **PGlite doesn't create parent folders.** The first curl smoke test hit a 500 on login. Fixed with `mkdir -p`, and it's why every API path got smoke-tested before any UI work.
- **The ESLint React-hooks rules** flagged setState-in-effect patterns in two generated components. I restructured them (a keyed remount, and a callback-based fetch) instead of disabling the rule.
- **Screenshot review** found literal backticks around inline code (a Tailwind Typography default) and the owner listed in their own share suggestions. Both fixed.

**Rejected from my own plan:**
- **A MIME-type allowlist for uploads.** Browsers report `.md` files as `text/markdown`, `text/plain`, or nothing at all. I replaced it with content checks: `.docx` must be a ZIP, and text must be valid UTF-8.
- **Next 16's scaffolded `cacheComponents: true`.** Every page here is dynamic, and it keeps routes mounted but hidden after navigation, which conflicts with flushing the save on unmount. I turned it off and documented why.
- **A meaningless test assertion** the AI generated (`expect(x).toEqual(expect.objectContaining({}) && …)`). I deleted it in review. Generated tests get read like any other code.

## How I verified correctness, UX and reliability

1. **Automated tests (40 Vitest cases + 1 end-to-end flow):** the permission matrix, the import pipeline including XSS stripping, the save queue's concurrency rules, the service layer against real Postgres, and an end-to-end flow (create → format → reload → share → read-only → 404) run against a **production build**. CI runs all of it on every push.
2. **API smoke tests with curl** for every error path: bad JSON, empty title, missing `baseVersion`, a viewer writing (403), a non-owner listing shares (403), a .pdf upload, a 4.5 MB upload.
3. **Two real browser sessions** editing the same document, to check the conflict banner and both ways of resolving it.
4. **Looking at screenshots** of every screen, including a 390 px-wide mobile view. They are kept in `docs/screenshots/`.
5. **Reading every diff** before accepting it. Most fixes above came from asking "what happens when two of these overlap?" or "what does the other driver return?". AI output tends to get those questions wrong.
