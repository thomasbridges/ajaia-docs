import { describe, expect, it } from "vitest";
import { assertCan, can, resolveRole, type Action, type Role } from "@/server/documents/access";

const ACTIONS: Action[] = ["read", "edit", "rename", "share", "delete"];

const EXPECTED: Record<Role, Action[]> = {
  owner: ["read", "edit", "rename", "share", "delete"],
  editor: ["read", "edit", "rename"],
  viewer: ["read"],
};

describe("access policy", () => {
  for (const role of Object.keys(EXPECTED) as Role[]) {
    for (const action of ACTIONS) {
      const allowed = EXPECTED[role].includes(action);
      it(`${role} ${allowed ? "can" : "cannot"} ${action}`, () => {
        expect(can(role, action)).toBe(allowed);
      });
    }
  }

  it("no role means no permissions", () => {
    for (const action of ACTIONS) expect(can(null, action)).toBe(false);
  });

  it("resolves owner before any share", () => {
    expect(resolveRole("u1", "u1", "viewer")).toBe("owner");
    expect(resolveRole("u1", "u2", "editor")).toBe("editor");
    expect(resolveRole("u1", "u2", null)).toBeNull();
  });

  it("assertCan: no access → 404 (hides existence), insufficient role → 403", () => {
    expect(() => assertCan(null, "read")).toThrow(expect.objectContaining({ status: 404 }));
    expect(() => assertCan("viewer", "edit")).toThrow(expect.objectContaining({ status: 403 }));
    expect(() => assertCan("owner", "delete")).not.toThrow();
  });
});
