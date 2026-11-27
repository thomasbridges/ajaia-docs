import Link from "next/link";
import type { SessionUser } from "@/server/auth/session";
import { Avatar } from "./ui/Avatar";
import { Logo } from "./ui/Logo";

export function AppHeader({ user }: { user: SessionUser }) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
        <Link href="/" className="rounded focus-visible:outline-2 focus-visible:outline-blue-500">
          <Logo />
        </Link>
        <div className="flex items-center gap-3">
          <span className="hidden text-right text-sm leading-tight sm:block">
            <span className="block font-medium">{user.name}</span>
            <span className="block text-xs text-slate-500">{user.email}</span>
          </span>
          <Avatar name={user.name} email={user.email} />
          <form action="/api/auth/logout" method="post">
            <button
              type="submit"
              className="rounded-md px-2.5 py-1.5 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
