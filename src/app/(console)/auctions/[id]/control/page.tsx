import { ControlRoom } from "@/components/live/control-room";

export const metadata = { title: "Control room" };

export default async function ControlPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ControlRoom auctionId={id} />;
}
