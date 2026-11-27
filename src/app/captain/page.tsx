import { redirect } from "next/navigation";
import { connectDB } from "@/server/db";
import { getCaptainSession } from "@/server/captain-session";
import { CaptainScreen } from "@/components/live/captain-screen";

export const metadata = { title: "Captain" };
export const dynamic = "force-dynamic";

export default async function CaptainPage() {
  await connectDB();
  const session = await getCaptainSession();
  if (!session) redirect("/join");
  return <CaptainScreen auctionId={session.aid} teamId={session.tid} />;
}
