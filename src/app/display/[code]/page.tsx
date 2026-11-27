import { notFound } from "next/navigation";
import { connectDB } from "@/server/db";
import { Auction } from "@/server/models";
import { DisplayScreen } from "@/components/live/display-screen";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  await connectDB();
  const a = /^[A-Z0-9]{6,12}$/i.test(code) ? await Auction.findOne({ displayCode: code.toUpperCase() }, { name: 1 }).lean() : null;
  return { title: a ? `${a.name} — Live` : "Auction display" };
}

/** Public projector screen. Resolves the display code to an auction and renders the live board. */
export default async function DisplayPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[A-Z0-9]{6,12}$/i.test(code)) notFound();
  await connectDB();
  const a = await Auction.findOne({ displayCode: code.toUpperCase() }, { _id: 1 }).lean();
  if (!a) notFound();
  return <DisplayScreen auctionId={a._id.toString()} />;
}
