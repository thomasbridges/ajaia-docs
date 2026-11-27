import type { ShareRole } from "@/server/db/schema";
import { ForbiddenError, NotFoundError } from "@/lib/errors";

/**
 * Access policy, kept as pure functions so it can be unit-tested exhaustively
 * and read in one glance.
 *
 *            read  edit  rename  share  delete
 *  owner      ✓     ✓      ✓      ✓      ✓
 *  editor     ✓     ✓      ✓      –      –
 *  viewer     ✓     –      –      –      –
 *  (none)     –     –      –      –      –   → 404, not 403 (don't leak existence)
 */
export type Role = "owner" | ShareRole;
export type Action = "read" | "edit" | "rename" | "share" | "delete";

const PERMISSIONS: Record<Role, ReadonlySet<Action>> = {
  owner: new Set(["read", "edit", "rename", "share", "delete"]),
  editor: new Set(["read", "edit", "rename"]),
  viewer: new Set(["read"]),
};

export function resolveRole(
  ownerId: string,
  userId: string,
  shareRole: ShareRole | null | undefined,
): Role | null {
  if (ownerId === userId) return "owner";
  return shareRole ?? null;
}

export function can(role: Role | null, action: Action): boolean {
  return role !== null && PERMISSIONS[role].has(action);
}

/** Throws NotFound when the user has no access at all, Forbidden when the role is insufficient. */
export function assertCan(role: Role | null, action: Action): asserts role is Role {
  if (role === null) throw new NotFoundError();
  if (!can(role, action)) {
    throw new ForbiddenError(FORBIDDEN_MESSAGES[action]);
  }
}

const FORBIDDEN_MESSAGES: Record<Action, string> = {
  read: "You don't have access to this document.",
  edit: "You have view-only access to this document.",
  rename: "You have view-only access to this document.",
  share: "Only the owner can manage sharing.",
  delete: "Only the owner can delete this document.",
};
