import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AppShell } from "@/components/layout/app-shell";

/** Every page in this group requires an organizer session. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  return (
    <AppShell user={{ name: session.user.name ?? "", email: session.user.email ?? "", image: session.user.image ?? null }}>{children}</AppShell>
  );
}
