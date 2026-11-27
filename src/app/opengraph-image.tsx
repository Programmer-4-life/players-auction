import { ImageResponse } from "next/og";
import { SITE } from "@/lib/site";

export const alt = SITE.title;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Share card used for Open Graph (WhatsApp, LinkedIn, Facebook, Slack) and Twitter/X. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          background: "radial-gradient(900px 500px at 50% -10%, rgba(245,179,1,0.22), transparent 60%), #05070c",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 72, height: 72, borderRadius: 18, background: "#f5b301", display: "flex", alignItems: "center", justifyContent: "center", gap: 9 }}>
            {[0, 1, 2].map((i) => (
              <div key={i} style={{ width: 8, height: i === 1 ? 40 : 34, background: "#14110a", borderRadius: 4 }} />
            ))}
          </div>
          <div style={{ fontSize: 34, fontWeight: 800, letterSpacing: 4, textTransform: "uppercase" }}>{SITE.name}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 24, fontWeight: 700, letterSpacing: 8, color: "#f5b301", textTransform: "uppercase" }}>Live player auctions</div>
          <div style={{ fontSize: 78, fontWeight: 900, lineHeight: 1.02, marginTop: 16, textTransform: "uppercase" }}>Bid. Build. Play.</div>
          <div style={{ fontSize: 30, color: "rgba(255,255,255,0.7)", marginTop: 20, maxWidth: 960 }}>
            Real-time bidding from captains&apos; phones, budgets, projector display and reusable auctions for any tournament.
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, color: "rgba(255,255,255,0.5)" }}>
          <span>Players · Teams · Categories · Live bidding · Squads</span>
          <span>© {new Date().getFullYear()} {SITE.author}</span>
        </div>
      </div>
    ),
    size,
  );
}
