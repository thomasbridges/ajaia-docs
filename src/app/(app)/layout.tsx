import { requireUser } from "@/server/auth/session";
import { AppHeader } from "@/components/AppHeader";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  // Pages also call requireUser() themselves; layouts don't re-run on every
  // client navigation, so this is for the header, not for security.
  const user = await requireUser();
  return (
    <>
      <AppHeader user={user} />
      <div className="flex flex-1 flex-col">{children}</div>
    </>
  );
}
