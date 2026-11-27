import type { JSONContent } from "@tiptap/core";

/**
 * Autosave queue: framework-free so it can be unit-tested.
 *
 * Guarantees:
 *  - Debounced: rapid keystrokes become one save.
 *  - Exactly ONE save in flight at a time. Edits made while a save is running
 *    are coalesced into the next save, which uses the version returned by the
 *    previous one. (Without this, two overlapping saves both send the same
 *    baseVersion and the user gets a 409 against their own edit.)
 *  - Network failures retry a few times, then report "offline" and keep the
 *    edit pending; the next edit (or `flush()`) tries again.
 *  - A 409 pauses saving until the user resolves the conflict; 401/403/404
 *    stop saving for good (access was revoked / doc deleted / signed out).
 */

export type SaveFailureKind =
  "conflict" | "forbidden" | "not_found" | "unauthorized" | "network" | "invalid";

export type SaveResult =
  { ok: true; version: number } | { ok: false; kind: SaveFailureKind; message?: string };

export type SaveFn = (
  content: JSONContent,
  baseVersion: number,
  options: { keepalive: boolean },
) => Promise<SaveResult>;

export type SaveStatus =
  "saved" | "unsaved" | "saving" | "offline" | "conflict" | "locked" | "error";

export interface SaveQueueOptions {
  save: SaveFn;
  initialVersion: number;
  debounceMs?: number;
  maxRetries?: number;
  retryDelayMs?: number;
  onStatus?: (status: SaveStatus) => void;
  /** Called once when saving stops because of a 409, or 401/403/404. */
  onBlocked?: (kind: Exclude<SaveFailureKind, "network" | "invalid">) => void;
  onError?: (message: string) => void;
}

export interface SaveQueue {
  schedule(content: JSONContent): void;
  flush(options?: { keepalive?: boolean }): Promise<void>;
  hasUnsavedChanges(): boolean;
  getVersion(): number;
  setVersion(version: number): void;
  /** After a conflict: save `content` on top of `latestVersion` (i.e. "overwrite with mine"). */
  resolveConflict(latestVersion: number, content: JSONContent): Promise<void>;
  /** After a conflict: discard local edits and continue from `latestVersion` (i.e. "reload latest"). */
  reset(latestVersion: number): void;
  /** The edit that couldn't be saved because of a conflict, if any. */
  getBlockedContent(): JSONContent | null;
  dispose(): void;
}

export function createSaveQueue(opts: SaveQueueOptions): SaveQueue {
  const { save, debounceMs = 800, maxRetries = 3, retryDelayMs = 1000 } = opts;

  let version = opts.initialVersion;
  let pending: JSONContent | null = null;
  let blocked: JSONContent | null = null;
  let inFlight: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let state: "active" | "paused" | "stopped" = "active";
  let status: SaveStatus = "saved";

  const setStatus = (s: SaveStatus) => {
    if (s !== status) {
      status = s;
      opts.onStatus?.(s);
    }
  };
  const clearTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  async function run(keepalive: boolean) {
    let attempts = 0;
    while (pending && state === "active") {
      const content = pending;
      pending = null;
      setStatus("saving");

      const result = await save(content, version, { keepalive });

      if (result.ok) {
        version = result.version;
        attempts = 0;
        continue;
      }

      switch (result.kind) {
        case "network": {
          pending ??= content; // keep it unless the user has typed something newer
          attempts++;
          if (attempts > maxRetries) {
            setStatus("offline");
            return;
          }
          await wait(retryDelayMs * attempts);
          continue;
        }
        case "conflict":
          state = "paused";
          blocked = pending ?? content;
          pending = null;
          setStatus("conflict");
          opts.onBlocked?.("conflict");
          return;
        case "forbidden":
        case "not_found":
        case "unauthorized":
          state = "stopped";
          pending = null;
          setStatus("locked");
          opts.onBlocked?.(result.kind);
          return;
        case "invalid":
          setStatus("error");
          opts.onError?.(result.message ?? "This change couldn't be saved.");
          return;
      }
    }
    if (state === "active") setStatus(pending ? "unsaved" : "saved");
  }

  function flush(options: { keepalive?: boolean } = {}): Promise<void> {
    clearTimer();
    if (inFlight) return inFlight; // the running loop will pick up anything pending
    if (!pending || state !== "active") return Promise.resolve();
    inFlight = run(options.keepalive ?? false).finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  return {
    schedule(content) {
      if (state !== "active") {
        if (state === "paused") blocked = content; // keep the latest local edit for "overwrite"
        return;
      }
      pending = content;
      if (status !== "saving") setStatus("unsaved");
      clearTimer();
      timer = setTimeout(() => void flush(), debounceMs);
    },
    flush,
    hasUnsavedChanges: () => pending !== null || inFlight !== null || blocked !== null,
    getVersion: () => version,
    setVersion(v) {
      version = v;
    },
    async resolveConflict(latestVersion, content) {
      version = latestVersion;
      blocked = null;
      state = "active";
      pending = content;
      await flush();
    },
    reset(latestVersion) {
      clearTimer();
      version = latestVersion;
      blocked = null;
      pending = null;
      state = "active";
      setStatus("saved");
    },
    getBlockedContent: () => blocked,
    dispose() {
      clearTimer();
      state = "stopped";
    },
  };
}
