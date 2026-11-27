import { redirect } from "next/navigation";
import { auth } from "@/auth";

/** Full-screen organizer console (no sidebar). Requires an organizer session. */
export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  return <div className="dark">{children}</div>;
}
