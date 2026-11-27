import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { DEMO_PASSWORD, DEMO_USERS } from "@/lib/demo-users";
import { Logo } from "@/components/ui/Logo";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { next } = await searchParams;
  const nextPath =
    typeof next === "string" && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  if (await getCurrentUser()) redirect(nextPath);

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <Logo className="text-xl" />
          <p className="mt-2 text-sm text-slate-500">Lightweight collaborative documents</p>
        </div>
        <LoginForm demoUsers={[...DEMO_USERS]} demoPassword={DEMO_PASSWORD} nextPath={nextPath} />
      </div>
    </main>
  );
}
