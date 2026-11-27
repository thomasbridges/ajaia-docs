"use client";

import type { JSONContent } from "@tiptap/core";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  createSaveQueue,
  type SaveFailureKind,
  type SaveQueue,
  type SaveResult,
  type SaveStatus,
} from "./saveQueue";

/** Browsers cap `keepalive` request bodies at 64 KB in total. */
const KEEPALIVE_MAX_BYTES = 60_000;

export type BlockedReason = Exclude<SaveFailureKind, "network" | "invalid">;

async function saveContent(
  documentId: string,
  content: JSONContent,
  baseVersion: number,
  { keepalive }: { keepalive: boolean },
): Promise<SaveResult> {
  const body = JSON.stringify({ content, baseVersion });
  try {
    const res = await fetch(`/api/documents/${documentId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: keepalive && body.length < KEEPALIVE_MAX_BYTES,
    });
    if (res.ok) {
      const data = (await res.json()) as { document: { version: number } };
      return { ok: true, version: data.document.version };
    }
    const error = (await res.json().catch(() => null))?.error;
    if (res.status === 409) return { ok: false, kind: "conflict" };
    if (res.status === 401) return { ok: false, kind: "unauthorized" };
    if (res.status === 403) return { ok: false, kind: "forbidden" };
    if (res.status === 404) return { ok: false, kind: "not_found" };
    if (res.status >= 500) return { ok: false, kind: "network" }; // transient: retry
    return { ok: false, kind: "invalid", message: error?.message };
  } catch {
    return { ok: false, kind: "network" };
  }
}

/**
 * React wiring for the save queue: creates it, flushes on tab hide / unmount,
 * warns before closing the tab with unsaved changes, and retries when the
 * browser comes back online.
 */
export function useAutosave(opts: {
  documentId: string;
  initialVersion: number;
  enabled: boolean;
  onBlocked: (reason: BlockedReason) => void;
}) {
  const { documentId, enabled } = opts;
  const [status, setStatus] = useState<SaveStatus>("saved");
  const queueRef = useRef<SaveQueue | null>(null);

  // Keep the latest callback/version without re-creating the queue.
  const onBlockedRef = useRef(opts.onBlocked);
  const initialVersionRef = useRef(opts.initialVersion);
  useEffect(() => {
    onBlockedRef.current = opts.onBlocked;
  });

  useEffect(() => {
    if (!enabled) return;
    const queue = createSaveQueue({
      save: (content, baseVersion, o) => saveContent(documentId, content, baseVersion, o),
      initialVersion: queueRef.current?.getVersion() ?? initialVersionRef.current,
      onStatus: setStatus,
      onBlocked: (reason) => onBlockedRef.current(reason as BlockedReason),
      onError: (message) => toast.error(message),
    });
    queueRef.current = queue;

    const onVisibility = () => {
      if (document.visibilityState === "hidden") void queue.flush({ keepalive: true });
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!queue.hasUnsavedChanges()) return;
      void queue.flush({ keepalive: true });
      e.preventDefault(); // shows the browser's "leave site?" prompt
    };
    const onOnline = () => void queue.flush();

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("online", onOnline);
      // Client-side navigation away (unmount): save whatever is pending.
      void queue.flush({ keepalive: true }).finally(() => queue.dispose());
    };
  }, [documentId, enabled]);

  return { status, queueRef };
}
