/**
 * Integration tests for the document service against a real (in-memory)
 * Postgres via PGlite. These exercise the access policy, sharing and the
 * optimistic-concurrency rules end to end through SQL.
 */
import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { getDb } from "@/server/db/client";
import { users } from "@/server/db/schema";
import {
  createDocument,
  deleteDocument,
  getDocument,
  listDocumentsForUser,
  listShares,
  renameDocument,
  revokeShare,
  shareDocument,
  updateDocumentContent,
} from "@/server/documents/service";

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

let alice: string;
let bob: string;
let carol: string;

beforeEach(async () => {
  const db = await getDb();
  await db.execute(sql`TRUNCATE document_shares, documents, users CASCADE`);
  const rows = await db
    .insert(users)
    .values([
      { email: "alice@test.dev", name: "Alice", passwordHash: "x" },
      { email: "bob@test.dev", name: "Bob", passwordHash: "x" },
      { email: "carol@test.dev", name: "Carol", passwordHash: "x" },
    ])
    .returning({ id: users.id, email: users.email });
  [alice, bob, carol] = ["alice", "bob", "carol"].map(
    (n) => rows.find((r) => r.email.startsWith(n))!.id,
  );
});

describe("document access", () => {
  it("owner can read; a user without access gets 404 (not 403)", async () => {
    const { id } = await createDocument(alice, { title: "Private" });

    await expect(getDocument(alice, id)).resolves.toMatchObject({
      title: "Private",
      role: "owner",
    });
    await expect(getDocument(carol, id)).rejects.toMatchObject({ status: 404 });
    await expect(
      updateDocumentContent(carol, id, { content: doc("x"), baseVersion: 1 }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("malformed ids are treated as not found", async () => {
    await expect(getDocument(alice, "not-a-uuid")).rejects.toMatchObject({ status: 404 });
  });

  it("viewer can read but not edit, rename, share or delete", async () => {
    const { id } = await createDocument(alice);
    await shareDocument(alice, id, { email: "bob@test.dev", role: "viewer" });

    await expect(getDocument(bob, id)).resolves.toMatchObject({ role: "viewer" });
    await expect(
      updateDocumentContent(bob, id, { content: doc("hi"), baseVersion: 1 }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(renameDocument(bob, id, "Mine now")).rejects.toMatchObject({ status: 403 });
    await expect(
      shareDocument(bob, id, { email: "carol@test.dev", role: "editor" }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(deleteDocument(bob, id)).rejects.toMatchObject({ status: 403 });
  });

  it("upgrading a viewer to editor (re-sharing) lets them edit", async () => {
    const { id } = await createDocument(alice);
    await shareDocument(alice, id, { email: "bob@test.dev", role: "viewer" });
    await shareDocument(alice, id, { email: "BOB@test.dev", role: "editor" }); // upsert, case-insensitive

    const result = await updateDocumentContent(bob, id, {
      content: doc("Bob was here"),
      baseVersion: 1,
    });
    expect(result.version).toBe(2);
    expect((await getDocument(alice, id)).content).toEqual(doc("Bob was here"));
    expect(await listShares(alice, id)).toHaveLength(1);
  });

  it("revoking access removes it immediately", async () => {
    const { id } = await createDocument(alice);
    await shareDocument(alice, id, { email: "bob@test.dev", role: "editor" });
    await revokeShare(alice, id, bob);
    await expect(getDocument(bob, id)).rejects.toMatchObject({ status: 404 });
  });

  it("rejects sharing with unknown users or the owner", async () => {
    const { id } = await createDocument(alice);
    await expect(
      shareDocument(alice, id, { email: "nobody@test.dev", role: "viewer" }),
    ).rejects.toMatchObject({ code: "user_not_found" });
    await expect(
      shareDocument(alice, id, { email: "alice@test.dev", role: "viewer" }),
    ).rejects.toMatchObject({ code: "cannot_share_with_owner" });
  });

  it("deleting a document cascades to its shares", async () => {
    const { id } = await createDocument(alice);
    await shareDocument(alice, id, { email: "bob@test.dev", role: "editor" });
    await deleteDocument(alice, id);
    const { shared } = await listDocumentsForUser(bob);
    expect(shared).toHaveLength(0);
  });
});

describe("listing", () => {
  it("separates owned from shared documents, newest first", async () => {
    const a1 = await createDocument(alice, { title: "Alice 1" });
    await createDocument(alice, { title: "Alice 2" });
    const b1 = await createDocument(bob, { title: "Bob 1" });
    await shareDocument(bob, b1.id, { email: "alice@test.dev", role: "viewer" });
    await shareDocument(alice, a1.id, { email: "carol@test.dev", role: "editor" });
    await renameDocument(alice, a1.id, "Alice 1 (edited)"); // bumps updatedAt

    const { owned, shared } = await listDocumentsForUser(alice);
    expect(owned.map((d) => d.title)).toEqual(["Alice 1 (edited)", "Alice 2"]);
    expect(owned[0].shareCount).toBe(1);
    expect(shared).toEqual([
      expect.objectContaining({
        title: "Bob 1",
        role: "viewer",
        owner: { name: "Bob", email: "bob@test.dev" },
      }),
    ]);
  });
});

describe("optimistic concurrency", () => {
  it("rejects a stale baseVersion with 409 and accepts the current one", async () => {
    const { id } = await createDocument(alice);
    await shareDocument(alice, id, { email: "bob@test.dev", role: "editor" });

    // Alice and Bob both loaded version 1. Alice saves first.
    await expect(
      updateDocumentContent(alice, id, { content: doc("Alice"), baseVersion: 1 }),
    ).resolves.toMatchObject({ version: 2 });
    // Bob's save is based on a stale version.
    await expect(
      updateDocumentContent(bob, id, { content: doc("Bob"), baseVersion: 1 }),
    ).rejects.toMatchObject({ status: 409 });
    // After reloading (version 2), Bob can save.
    await expect(
      updateDocumentContent(bob, id, { content: doc("Bob"), baseVersion: 2 }),
    ).resolves.toMatchObject({ version: 3 });
  });

  it("renames do not bump the version, so they can't conflict with content saves", async () => {
    const { id } = await createDocument(alice);
    await renameDocument(alice, id, "New title");
    await expect(
      updateDocumentContent(alice, id, { content: doc("x"), baseVersion: 1 }),
    ).resolves.toMatchObject({ version: 2 });
  });

  it("rejects content that doesn't match the editor schema", async () => {
    const { id } = await createDocument(alice);
    const bad = { type: "doc", content: [{ type: "iframe", attrs: { src: "https://evil" } }] };
    await expect(
      updateDocumentContent(alice, id, { content: bad, baseVersion: 1 }),
    ).rejects.toMatchObject({ status: 400, code: "invalid_content" });
    await expect(
      updateDocumentContent(alice, id, { content: "<p>html</p>", baseVersion: 1 }),
    ).rejects.toMatchObject({ status: 400 });
  });
});
