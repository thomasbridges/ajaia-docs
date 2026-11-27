import { describe, expect, it, vi } from "vitest";
import { createSaveQueue, type SaveFn, type SaveResult } from "@/components/editor/saveQueue";

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

/** A save function whose calls we resolve manually, to simulate slow requests. */
function controllableSave() {
  const calls: { baseVersion: number; text: string; resolve: (r: SaveResult) => void }[] = [];
  const save: SaveFn = (content, baseVersion) =>
    new Promise((resolve) => {
      calls.push({ baseVersion, text: JSON.stringify(content), resolve });
    });
  return { save, calls };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("save queue", () => {
  it("keeps one save in flight and chains versions (no self-inflicted 409)", async () => {
    const { save, calls } = controllableSave();
    const q = createSaveQueue({ save, initialVersion: 1, debounceMs: 0 });

    q.schedule(doc("a"));
    void q.flush();
    expect(calls).toHaveLength(1);
    expect(calls[0].baseVersion).toBe(1);

    // The user keeps typing while the first save is still running.
    q.schedule(doc("ab"));
    q.schedule(doc("abc"));
    void q.flush();
    expect(calls).toHaveLength(1); // still only one request in flight

    calls[0].resolve({ ok: true, version: 2 });
    await tick();

    // The coalesced follow-up save uses the version returned by the first one.
    expect(calls).toHaveLength(2);
    expect(calls[1].baseVersion).toBe(2);
    expect(calls[1].text).toContain("abc");

    calls[1].resolve({ ok: true, version: 3 });
    await tick();
    expect(q.getVersion()).toBe(3);
    expect(q.hasUnsavedChanges()).toBe(false);
  });

  it("debounces rapid edits into a single save", async () => {
    vi.useFakeTimers();
    const save = vi.fn<SaveFn>(async () => ({ ok: true, version: 2 }));
    const q = createSaveQueue({ save, initialVersion: 1, debounceMs: 800 });

    q.schedule(doc("h"));
    q.schedule(doc("he"));
    q.schedule(doc("hello"));
    await vi.advanceTimersByTimeAsync(799);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(save.mock.calls[0][0])).toContain("hello");
    vi.useRealTimers();
  });

  it("pauses on conflict, keeps the local edit, and can overwrite on the latest version", async () => {
    const statuses: string[] = [];
    const onBlocked = vi.fn();
    const save = vi
      .fn<SaveFn>()
      .mockResolvedValueOnce({ ok: false, kind: "conflict" })
      .mockResolvedValueOnce({ ok: true, version: 6 });
    const q = createSaveQueue({
      save,
      initialVersion: 1,
      debounceMs: 0,
      onBlocked,
      onStatus: (s) => statuses.push(s),
    });

    q.schedule(doc("mine"));
    await q.flush();
    expect(onBlocked).toHaveBeenCalledWith("conflict");
    expect(statuses.at(-1)).toBe("conflict");
    expect(q.getBlockedContent()).toEqual(doc("mine"));

    // Further typing while in conflict doesn't fire requests.
    q.schedule(doc("mine, edited"));
    await q.flush();
    expect(save).toHaveBeenCalledTimes(1);

    await q.resolveConflict(5, q.getBlockedContent()!);
    expect(save).toHaveBeenLastCalledWith(doc("mine, edited"), 5, { keepalive: false });
    expect(q.getVersion()).toBe(6);
    expect(statuses.at(-1)).toBe("saved");
  });

  it("retries network errors, then reports offline and keeps the edit", async () => {
    const statuses: string[] = [];
    const save = vi.fn<SaveFn>(async () => ({ ok: false, kind: "network" }));
    const q = createSaveQueue({
      save,
      initialVersion: 1,
      debounceMs: 0,
      maxRetries: 2,
      retryDelayMs: 1,
      onStatus: (s) => statuses.push(s),
    });

    q.schedule(doc("x"));
    await q.flush();
    expect(save).toHaveBeenCalledTimes(3); // 1 try + 2 retries
    expect(statuses.at(-1)).toBe("offline");
    expect(q.hasUnsavedChanges()).toBe(true);
  });

  it("stops saving for good when access is revoked", async () => {
    const onBlocked = vi.fn();
    const save = vi.fn<SaveFn>(async () => ({ ok: false, kind: "forbidden" }));
    const q = createSaveQueue({ save, initialVersion: 1, debounceMs: 0, onBlocked });

    q.schedule(doc("x"));
    await q.flush();
    q.schedule(doc("y"));
    await q.flush();
    expect(save).toHaveBeenCalledTimes(1);
    expect(onBlocked).toHaveBeenCalledWith("forbidden");
  });
});
