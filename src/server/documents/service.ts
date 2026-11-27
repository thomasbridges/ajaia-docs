import type { JSONContent } from "@tiptap/core";
import { and, desc, eq, sql } from "drizzle-orm";
import { getDb } from "@/server/db/client";
import { documentShares, documents, users, type ShareRole } from "@/server/db/schema";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { emptyDoc } from "@/lib/editor/extensions";
import { DEFAULT_TITLE, normalizeEmail, uuidSchema } from "@/lib/validation";
import { assertCan, resolveRole, type Role } from "./access";
import { convertFileToDocument } from "./import";
import { assertValidContent } from "./validate-content";

/**
 * Document service: the only place that reads or writes documents and shares.
 * Every function takes the acting user's id and enforces the access policy
 * itself, so route handlers and server components can't forget to.
 */

export interface DocumentView {
  id: string;
  title: string;
  content: JSONContent;
  version: number;
  role: Role;
  owner: { id: string; name: string; email: string };
  updatedAt: string;
}

export interface OwnedDocumentSummary {
  id: string;
  title: string;
  updatedAt: string;
  shareCount: number;
}

export interface SharedDocumentSummary {
  id: string;
  title: string;
  updatedAt: string;
  role: ShareRole;
  owner: { name: string; email: string };
}

export interface ShareView {
  userId: string;
  name: string;
  email: string;
  role: ShareRole;
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

async function loadWithRole(userId: string, documentId: string) {
  // Postgres rejects malformed UUIDs with an error; treat them as "not found".
  if (!uuidSchema.safeParse(documentId).success) throw new NotFoundError();

  const db = await getDb();
  const [row] = await db
    .select({
      doc: documents,
      owner: { id: users.id, name: users.name, email: users.email },
      shareRole: documentShares.role,
    })
    .from(documents)
    .innerJoin(users, eq(users.id, documents.ownerId))
    .leftJoin(
      documentShares,
      and(eq(documentShares.documentId, documents.id), eq(documentShares.userId, userId)),
    )
    .where(eq(documents.id, documentId))
    .limit(1);

  const role = row ? resolveRole(row.doc.ownerId, userId, row.shareRole) : null;
  return { row, role };
}

export async function getDocument(userId: string, documentId: string): Promise<DocumentView> {
  const { row, role } = await loadWithRole(userId, documentId);
  assertCan(role, "read");
  return {
    id: row!.doc.id,
    title: row!.doc.title,
    content: row!.doc.content,
    version: row!.doc.version,
    role,
    owner: row!.owner,
    updatedAt: row!.doc.updatedAt.toISOString(),
  };
}

export async function listDocumentsForUser(userId: string): Promise<{
  owned: OwnedDocumentSummary[];
  shared: SharedDocumentSummary[];
}> {
  const db = await getDb();

  const owned = await db
    .select({
      id: documents.id,
      title: documents.title,
      updatedAt: documents.updatedAt,
      shareCount: sql<number>`(select count(*)::int from ${documentShares} where ${documentShares.documentId} = ${documents.id})`,
    })
    .from(documents)
    .where(eq(documents.ownerId, userId))
    .orderBy(desc(documents.updatedAt));

  const shared = await db
    .select({
      id: documents.id,
      title: documents.title,
      updatedAt: documents.updatedAt,
      role: documentShares.role,
      owner: { name: users.name, email: users.email },
    })
    .from(documentShares)
    .innerJoin(documents, eq(documents.id, documentShares.documentId))
    .innerJoin(users, eq(users.id, documents.ownerId))
    .where(eq(documentShares.userId, userId))
    .orderBy(desc(documents.updatedAt));

  return {
    owned: owned.map((d) => ({
      ...d,
      shareCount: Number(d.shareCount),
      updatedAt: d.updatedAt.toISOString(),
    })),
    shared: shared.map((d) => ({ ...d, updatedAt: d.updatedAt.toISOString() })),
  };
}

// ---------------------------------------------------------------------------
// Writes
// ---------------------------------------------------------------------------

export async function createDocument(
  userId: string,
  input: { title?: string; content?: JSONContent } = {},
): Promise<{ id: string }> {
  const db = await getDb();
  const content = input.content ? assertValidContent(input.content) : emptyDoc();
  const [doc] = await db
    .insert(documents)
    .values({ ownerId: userId, title: input.title?.trim() || DEFAULT_TITLE, content })
    .returning({ id: documents.id });
  return doc;
}

export async function importDocument(
  userId: string,
  file: { name: string; bytes: Uint8Array },
): Promise<{ id: string }> {
  const { title, content } = await convertFileToDocument(file);
  return createDocument(userId, { title, content });
}

/**
 * Optimistic concurrency: the write only succeeds if the document is still at
 * the version the client last saw. Zero rows returned ⇒ someone else saved
 * first ⇒ 409. We read the result via `.returning()` (never rowCount), which
 * behaves identically on node-postgres and PGlite.
 */
export async function updateDocumentContent(
  userId: string,
  documentId: string,
  input: { content: unknown; baseVersion: number },
): Promise<{ version: number; updatedAt: string }> {
  const { role } = await loadWithRole(userId, documentId);
  assertCan(role, "edit");
  const content = assertValidContent(input.content);

  const db = await getDb();
  const [updated] = await db
    .update(documents)
    .set({ content, version: sql`${documents.version} + 1`, updatedAt: new Date() })
    .where(and(eq(documents.id, documentId), eq(documents.version, input.baseVersion)))
    .returning({ version: documents.version, updatedAt: documents.updatedAt });

  if (!updated) throw new ConflictError();
  return { version: updated.version, updatedAt: updated.updatedAt.toISOString() };
}

/** Renames are last-write-wins and deliberately don't bump `version`. */
export async function renameDocument(
  userId: string,
  documentId: string,
  title: string,
): Promise<{ title: string }> {
  const { role } = await loadWithRole(userId, documentId);
  assertCan(role, "rename");
  const db = await getDb();
  const [updated] = await db
    .update(documents)
    .set({ title: title.trim() || DEFAULT_TITLE, updatedAt: new Date() })
    .where(eq(documents.id, documentId))
    .returning({ title: documents.title });
  if (!updated) throw new NotFoundError();
  return updated;
}

export async function deleteDocument(userId: string, documentId: string): Promise<void> {
  const { role } = await loadWithRole(userId, documentId);
  assertCan(role, "delete");
  const db = await getDb();
  await db.delete(documents).where(eq(documents.id, documentId)); // shares cascade
}

// ---------------------------------------------------------------------------
// Sharing (owner only)
// ---------------------------------------------------------------------------

export async function listShares(userId: string, documentId: string): Promise<ShareView[]> {
  const { role } = await loadWithRole(userId, documentId);
  assertCan(role, "share");
  const db = await getDb();
  return db
    .select({ userId: users.id, name: users.name, email: users.email, role: documentShares.role })
    .from(documentShares)
    .innerJoin(users, eq(users.id, documentShares.userId))
    .where(eq(documentShares.documentId, documentId))
    .orderBy(users.name);
}

/** Grants access, or changes the role if the user already has access. */
export async function shareDocument(
  userId: string,
  documentId: string,
  input: { email: string; role: ShareRole },
): Promise<ShareView> {
  const { row, role } = await loadWithRole(userId, documentId);
  assertCan(role, "share");

  const db = await getDb();
  const email = normalizeEmail(input.email);
  const [target] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!target) {
    throw new ValidationError(
      `No user with the email ${email}. (Demo accounts: alice@ajaia.test, bob@ajaia.test, carol@ajaia.test)`,
      "user_not_found",
    );
  }
  if (target.id === row!.doc.ownerId) {
    throw new ValidationError("You already own this document.", "cannot_share_with_owner");
  }

  await db
    .insert(documentShares)
    .values({ documentId, userId: target.id, role: input.role })
    .onConflictDoUpdate({
      target: [documentShares.documentId, documentShares.userId],
      set: { role: input.role },
    });

  return { userId: target.id, name: target.name, email: target.email, role: input.role };
}

export async function revokeShare(
  userId: string,
  documentId: string,
  targetUserId: string,
): Promise<void> {
  const { role } = await loadWithRole(userId, documentId);
  assertCan(role, "share");
  if (!uuidSchema.safeParse(targetUserId).success) return;
  const db = await getDb();
  await db
    .delete(documentShares)
    .where(and(eq(documentShares.documentId, documentId), eq(documentShares.userId, targetUserId)));
}
