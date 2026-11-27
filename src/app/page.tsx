import Link from "next/link";
import { redirect } from "next/navigation";
import { Gavel, MonitorPlay, Smartphone, Users } from "lucide-react";
import { auth } from "@/auth";
import { Brand } from "@/components/brand";
import { SiteFooter } from "@/components/site-footer";
import { Button } from "@/components/ui/button";

export default async function Home() {
  const session = await auth();
  if (session?.user?.id) redirect("/dashboard");

  const features = [
    { icon: Gavel, title: "Live bidding", text: "Real-time bids with server-validated budgets, increments and a synced countdown." },
    { icon: Smartphone, title: "Captain PINs", text: "Captains join from their phones with a team PIN — no account needed." },
    { icon: MonitorPlay, title: "Projector mode", text: "A big-screen display for the room with animated SOLD announcements." },
    { icon: Users, title: "Squads & reuse", text: "Drag-and-drop squads, retentions and reusable auctions for next season." },
  ];

  return (
    <main className="arena-bg min-h-dvh text-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-6 sm:px-6">
        <Brand light />
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" className="text-white hover:bg-white/10">
            <Link href="/join">Captain login</Link>
          </Button>
          <Button asChild variant="accent">
            <Link href="/login">Organizer sign in</Link>
          </Button>
        </div>
      </header>

      <section className="mx-auto max-w-6xl px-4 pb-20 pt-12 sm:px-6 sm:pt-20">
        <p className="text-sm font-bold uppercase tracking-[0.3em] text-gold">For leagues, clubs, schools & company tournaments</p>
        <h1 className="mt-4 max-w-4xl font-display text-5xl font-extrabold uppercase leading-[0.95] tracking-tight sm:text-7xl">
          Run your cricket player auction <span className="text-gold">live</span>.
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-white/70">
          Build your player pool, set categories and budgets, and let captains bid from their phones while the room watches the big screen.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="xl" variant="accent">
            <Link href="/login">Start an auction</Link>
          </Button>
          <Button asChild size="xl" variant="outline" className="border-white/20 bg-transparent text-white hover:bg-white/10">
            <Link href="/join">I have a captain PIN</Link>
          </Button>
        </div>

        <div className="mt-20 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f) => (
            <div key={f.title} className="rounded-xl border border-white/10 bg-white/[0.03] p-5">
              <f.icon className="size-6 text-gold" />
              <h3 className="mt-3 font-display text-xl font-bold uppercase tracking-wide">{f.title}</h3>
              <p className="mt-1 text-sm text-white/60">{f.text}</p>
            </div>
          ))}
        </div>
      </section>
      <SiteFooter dark className="border-t border-white/10" />
    </main>
  );
}
