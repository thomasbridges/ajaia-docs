"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Avatar } from "@/components/ui/Avatar";

interface DemoUser {
  name: string;
  email: string;
  blurb: string;
}

export function LoginForm({
  demoUsers,
  demoPassword,
  nextPath,
}: {
  demoUsers: DemoUser[];
  demoPassword: string;
  nextPath: string;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  async function signIn(emailToUse: string, passwordToUse: string) {
    setError(null);
    setPending(emailToUse);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailToUse, password: passwordToUse }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.error?.message ?? "Sign-in failed. Please try again.");
        setPending(null);
        return;
      }
      router.replace(nextPath);
      router.refresh();
    } catch {
      setError("Can't reach the server. Check your connection and try again.");
      setPending(null);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void signIn(email, password);
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="text-base font-semibold">Sign in with a demo account</h1>
        <p className="mt-1 text-sm text-slate-500">One click. Switch users to try sharing.</p>
        <ul className="mt-4 space-y-2">
          {demoUsers.map((u) => (
            <li key={u.email}>
              <button
                type="button"
                onClick={() => void signIn(u.email, demoPassword)}
                disabled={pending !== null}
                className="flex w-full items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5 text-left transition hover:border-blue-300 hover:bg-blue-50 disabled:opacity-60"
              >
                <Avatar name={u.name} email={u.email} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{u.name}</span>
                  <span className="block truncate text-xs text-slate-500">
                    {u.email} · {u.blurb}
                  </span>
                </span>
                <span className="text-xs font-medium text-blue-700">
                  {pending === u.email ? "Signing in…" : "Sign in →"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <form
        onSubmit={onSubmit}
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        noValidate
      >
        <h2 className="text-sm font-semibold">Or sign in with email</h2>
        <label className="mt-4 block text-sm">
          <span className="text-slate-600">Email</span>
          <input
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            placeholder="alice@ajaia.test"
          />
        </label>
        <label className="mt-3 block text-sm">
          <span className="text-slate-600">Password</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            placeholder={demoPassword}
          />
        </label>
        {error && (
          <p role="alert" className="mt-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending !== null}
          className="mt-4 w-full rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {pending === email && pending ? "Signing in…" : "Sign in"}
        </button>
        <p className="mt-3 text-center text-xs text-slate-500">
          All demo accounts use the password{" "}
          <code className="rounded bg-slate-100 px-1">{demoPassword}</code>
        </p>
      </form>
    </div>
  );
}
