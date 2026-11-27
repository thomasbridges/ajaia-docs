import { generateJSON } from "@tiptap/html/server";
import type { JSONContent } from "@tiptap/core";
import { inArray } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { createBaseExtensions } from "@/lib/editor/extensions";
import { DEMO_PASSWORD, DEMO_USERS } from "@/lib/demo-users";
import type { DB } from "./client";
import { documentShares, documents, users } from "./schema";

/**
 * Idempotent, non-destructive seed. Safe to run on every deploy:
 * existing users, documents and shares are left untouched
 * (ON CONFLICT DO NOTHING), so reviewers' edits survive redeploys.
 */

// Fixed ids so re-running the seed recognises its own documents.
const WELCOME_DOC_ID = "00000000-0000-4000-8000-000000000001";
const PLANNING_DOC_ID = "00000000-0000-4000-8000-000000000002";

const html = (s: string): JSONContent => generateJSON(s, createBaseExtensions()) as JSONContent;

const WELCOME_HTML = `
<h1>Welcome to Ajaia Docs</h1>
<p>This is a <strong>lightweight collaborative editor</strong>. Everything you type is <em>saved automatically</em>, and formatting is preserved when you reopen a document.</p>
<h2>Try it out</h2>
<ul>
  <li>Format text with <strong>bold</strong>, <em>italic</em> and <u>underline</u> (⌘/Ctrl + B, I, U)</li>
  <li>Use headings and lists from the toolbar, or type <code>#</code>, <code>-</code> or <code>1.</code> at the start of a line</li>
  <li>Click <strong>Share</strong> to give someone view or edit access</li>
</ul>
<h2>Demo accounts</h2>
<ol>
  <li><strong>Alice</strong> owns this document</li>
  <li><strong>Bob</strong> can edit it (shared as Editor)</li>
  <li><strong>Carol</strong> has no access and gets a "not found" page</li>
</ol>
<p>All demo accounts use the password <code>${DEMO_PASSWORD}</code>.</p>`;

const PLANNING_HTML = `
<h1>Q3 planning notes</h1>
<p>Owned by Bob and shared with Alice as a <strong>Viewer</strong>, so Alice can read but not edit.</p>
<h2>Priorities</h2>
<ol>
  <li>Ship the document editor MVP</li>
  <li>Collect feedback from two internal teams</li>
  <li>Decide on real-time collaboration</li>
</ol>`;

export async function seed(db: DB): Promise<void> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await db
    .insert(users)
    .values(DEMO_USERS.map((u) => ({ email: u.email, name: u.name, passwordHash })))
    .onConflictDoNothing({ target: users.email });

  const rows = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(
      inArray(
        users.email,
        DEMO_USERS.map((u) => u.email),
      ),
    );
  const idOf = (email: string) => rows.find((r) => r.email === email)!.id;
  const alice = idOf("alice@ajaia.test");
  const bob = idOf("bob@ajaia.test");

  await db
    .insert(documents)
    .values([
      {
        id: WELCOME_DOC_ID,
        ownerId: alice,
        title: "Welcome to Ajaia Docs",
        content: html(WELCOME_HTML),
      },
      {
        id: PLANNING_DOC_ID,
        ownerId: bob,
        title: "Q3 planning notes",
        content: html(PLANNING_HTML),
      },
    ])
    .onConflictDoNothing({ target: documents.id });

  // Only add the demo shares if the seed documents are still owned as seeded.
  const seededDocs = await db
    .select({ id: documents.id })
    .from(documents)
    .where(inArray(documents.id, [WELCOME_DOC_ID, PLANNING_DOC_ID]));
  if (seededDocs.length === 2) {
    await db
      .insert(documentShares)
      .values([
        { documentId: WELCOME_DOC_ID, userId: bob, role: "editor" },
        { documentId: PLANNING_DOC_ID, userId: alice, role: "viewer" },
      ])
      .onConflictDoNothing();
  }
}

/** Destructive: wipes everything and re-seeds. Used by `npm run db:reset` only. */
export async function resetAndSeed(db: DB): Promise<void> {
  await db.delete(documentShares);
  await db.delete(documents);
  await db.delete(users);
  await seed(db);
}
