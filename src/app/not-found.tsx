import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="arena-bg grid min-h-dvh place-items-center px-4 text-center text-white">
      <div>
        <p className="font-display text-8xl font-black text-gold">404</p>
        <p className="mt-2 font-display text-2xl font-bold uppercase">Out of bounds</p>
        <p className="mt-1 text-white/60">That page or auction doesn&apos;t exist.</p>
        <Button asChild variant="accent" className="mt-6">
          <Link href="/">Back to the pavilion</Link>
        </Button>
      </div>
    </main>
  );
}
