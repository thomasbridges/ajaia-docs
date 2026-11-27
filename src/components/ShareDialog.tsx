"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { api } from "@/lib/api-client";
import { DEMO_USERS } from "@/lib/demo-users";
import { Avatar } from "./ui/Avatar";

type ShareRole = "viewer" | "editor";
interface Share {
  userId: string;
  name: string;
  email: string;
  role: ShareRole;
}

/** Owner-only dialog: grant access by email, change roles, revoke. */
export function ShareDialog({
  documentId,
  title,
  owner,
  onClose,
}: {
  documentId: string;
  title: string;
  owner: { name: string; email: string };
  onClose: () => void;
}) {
  const [shares, setShares] = useState<Share[] | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ShareRole>("editor");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const base = `/api/documents/${documentId}/shares`;

  useEffect(() => {
    let cancelled = false;
    api<{ shares: Share[] }>(base)
      .then(({ shares }) => !cancelled && setShares(shares))
      .catch((err: Error) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [base]);

  useEffect(() => {
    emailRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function upsert(targetEmail: string, targetRole: ShareRole) {
    setError(null);
    setBusy(true);
    try {
      const { share } = await api<{ share: Share }>(base, {
        method: "POST",
        body: JSON.stringify({ email: targetEmail, role: targetRole }),
      });
      setShares((prev) => {
        const rest = (prev ?? []).filter((s) => s.userId !== share.userId);
        return [...rest, share].sort((a, b) => a.name.localeCompare(b.name));
      });
      return share;
    } catch (err) {
      setError((err as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const share = await upsert(email, role);
    if (share) {
      toast.success(
        `Shared with ${share.name} (${share.role === "editor" ? "can edit" : "view only"})`,
      );
      setEmail("");
    }
  }

  async function revoke(share: Share) {
    setBusy(true);
    try {
      await api(`${base}/${share.userId}`, { method: "DELETE" });
      setShares((prev) => (prev ?? []).filter((s) => s.userId !== share.userId));
      toast.success(`Removed ${share.name}'s access`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const suggestions = DEMO_USERS.filter(
    (u) => u.email !== owner.email && !shares?.some((s) => s.email === u.email),
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-4 pt-[12vh]"
      onMouseDown={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        onMouseDown={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="share-title" className="text-base font-semibold">
            Share “<span className="break-all">{title}</span>”
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            ✕
          </button>
        </div>

        <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-2 sm:flex-row" noValidate>
          <label className="sr-only" htmlFor="share-email">
            Email
          </label>
          <input
            id="share-email"
            ref={emailRef}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Add people by email"
            list="share-suggestions"
            className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
          />
          <datalist id="share-suggestions">
            {suggestions.map((u) => (
              <option key={u.email} value={u.email}>
                {u.name}
              </option>
            ))}
          </datalist>
          <label className="sr-only" htmlFor="share-role">
            Role
          </label>
          <select
            id="share-role"
            value={role}
            onChange={(e) => setRole(e.target.value as ShareRole)}
            className="rounded-md border border-slate-300 px-2 py-2 text-sm focus:border-blue-500 focus:outline-none"
          >
            <option value="editor">Can edit</option>
            <option value="viewer">View only</option>
          </select>
          <button
            type="submit"
            disabled={busy || !email.trim()}
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            Share
          </button>
        </form>

        {error && (
          <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-slate-500">
          People with access
        </h3>
        <ul className="mt-2 divide-y divide-slate-100">
          <li className="flex items-center gap-3 py-2.5">
            <Avatar name={owner.name} email={owner.email} />
            <span className="min-w-0 flex-1 text-sm">
              <span className="block font-medium">{owner.name} (you)</span>
              <span className="block truncate text-xs text-slate-500">{owner.email}</span>
            </span>
            <span className="text-xs text-slate-500">Owner</span>
          </li>
          {shares === null && !error && <li className="py-3 text-sm text-slate-500">Loading…</li>}
          {shares?.map((s) => (
            <li key={s.userId} className="flex items-center gap-3 py-2.5">
              <Avatar name={s.name} email={s.email} />
              <span className="min-w-0 flex-1 text-sm">
                <span className="block font-medium">{s.name}</span>
                <span className="block truncate text-xs text-slate-500">{s.email}</span>
              </span>
              <select
                aria-label={`Role for ${s.name}`}
                value={s.role}
                disabled={busy}
                onChange={(e) => void upsert(s.email, e.target.value as ShareRole)}
                className="rounded-md border border-slate-200 px-1.5 py-1 text-xs"
              >
                <option value="editor">Can edit</option>
                <option value="viewer">View only</option>
              </select>
              <button
                type="button"
                disabled={busy}
                onClick={() => void revoke(s)}
                className="rounded px-1.5 py-1 text-xs text-slate-500 hover:bg-red-50 hover:text-red-700"
              >
                Remove
              </button>
            </li>
          ))}
        </ul>

        <p className="mt-4 text-xs text-slate-500">
          Demo accounts you can share with:{" "}
          {DEMO_USERS.filter((u) => u.email !== owner.email)
            .map((u) => u.email)
            .join(", ")}
          . Only you, the owner, can see and change this list.
        </p>
      </div>
    </div>
  );
}
