# Cricket Auction

A full-stack platform for running live cricket player auctions for any tournament — leagues, clubs, schools or company events: a player and team library, configurable categories and budgets, **real-time bidding from captains' phones**, a projector display, drag-and-drop squads, and auctions you can reuse next season.

Three experiences:

| Who | Where | What |
|-----|-------|------|
| **Organizer** | `/dashboard` (Google sign-in) | Players, teams, categories, auction setup, control room, squads, reports |
| **Captain** | `/join` → `/captain` (team PIN, no account) | Mobile bidding screen with budget, limits and squad |
| **Room** | `/display/{code}` (public) | Full-screen projector board with animated SOLD/UNSOLD |

## Stack

Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · shadcn-style Radix components · MongoDB + Mongoose · Auth.js v5 (Google) · Socket.IO (or Ably) · dnd-kit · Zod · Zustand · Vitest.

Design notes, the data model, the auction state machine and the concurrency strategy are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Quick start (local)

Requirements: **Node.js ≥ 20.9** and a MongoDB (Atlas free tier, a local `mongod`, or the built-in throwaway DB below).

```bash
npm install
cp .env.example .env.local        # then fill in the values (see below)
npm run dev                       # http://localhost:3000  (Next.js + Socket.IO)
```

No MongoDB installed? Run a throwaway in-memory database in a second terminal (data is lost when it stops):

```bash
npm run db:memory                 # serves mongodb://127.0.0.1:27017
```

Optional demo data (40 players, 4 teams, a draft auction) for the account you will sign in with:

```bash
SEED_USER_EMAIL=you@gmail.com npm run seed      # PowerShell: $env:SEED_USER_EMAIL="you@gmail.com"; npm run seed
```

### Environment variables

| Variable | Required | Notes |
|----------|----------|-------|
| `MONGODB_URI` | yes | e.g. `mongodb+srv://…/cricket-auction` |
| `AUTH_SECRET` | yes | `npx auth secret` or `openssl rand -base64 32`. Also signs captain PIN sessions. |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | yes (prod) | Google OAuth client |
| `AUTH_URL` | prod | Public URL, e.g. `https://auction.example.com` |
| `AUTH_TRUST_HOST` | behind proxies | `true` on Vercel/Render/Railway |
| `ENABLE_DEV_LOGIN` | no | `true` enables an email-only login for local testing. **Ignored when `NODE_ENV=production`.** |
| `NEXT_PUBLIC_REALTIME_PROVIDER` | no | `socketio` (default) or `ably` |
| `ABLY_API_KEY` | if ably | Server-side only; browsers get scoped subscribe-only tokens |
| `PORT` | no | Custom server port (default 3000) |

### Google OAuth setup

1. [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → **Create credentials → OAuth client ID → Web application**.
2. Authorized JavaScript origin: `http://localhost:3000` (and your production URL).
3. Authorized redirect URI: `http://localhost:3000/api/auth/callback/google` (and `https://your-domain/api/auth/callback/google`).
4. Put the client ID/secret in `.env.local`.

## Running an auction

1. **Library** — add players (or import CSV/XLSX from *Players → Import*; a template is provided), teams and categories.
2. **New auction** — name, budget & squad rules, increments (optionally by price range), timer, categories with per-team budget caps, then pick teams and players.
3. **Setup page** — fine-tune teams (budget overrides, per-team category caps), players and base prices. Retain players on the **Squads** page (draft auctions treat drops as retentions).
4. **PINs & display** tab — share each captain's PIN (or join link) privately; open the projector display on the big screen.
5. **Start auction** → **Control room**: *Next player* (random or by category, or pick from the pool), bid on behalf of teams, *Sell*, *Mark unsold*, *Undo last bid*, *Undo last result*, *Withdraw*, *Reset timer*, *Pause/Resume*, *End auction*. Keyboard: `N` next · `S` sell · `U` unsold · `Z` undo bid · `R` reset timer · `P` pause.
6. When the countdown hits zero the server sells to the highest bidder (or marks unsold) and deducts the budget automatically.
7. Afterwards: **Squads** (drag-and-drop reassignment, re-validated), **Summary** (stats, PDF and Excel reports), **Activity log** (CSV export).
8. Next season: **Reuse** creates a *new* auction with the same teams, players, categories and budgets — optionally retaining last season's squads. The original is never modified.

### Bidding rules enforced on the server

Budget remaining · per-team category budget · category player cap · max squad size · min increment (with price-range rules) · max bid · optional *min-squad reserve* (a team can't spend so much it can't complete its minimum squad) · team must participate · can't outbid yourself · bids after the deadline rejected · stale/simultaneous bids rejected via optimistic concurrency (exactly one wins) · per-team and per-IP rate limiting.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Dev server (Next.js + Socket.IO, hot reload) |
| `npm run build` / `npm start` | Production build / start custom server |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (rules engine) + integration tests on an in-memory MongoDB (bidding, concurrency, undo, squads, reuse, authorization) |
| `npm run seed` | Demo data for `SEED_USER_EMAIL` |
| `npm run db:memory` | Throwaway local MongoDB |

The first `npm test` / `npm run db:memory` downloads a MongoDB binary (~100 MB) into the npm cache.

## Deployment

### Option A — a Node host (recommended: Render, Railway, Fly.io, a VM)

Socket.IO needs a long-running process; the custom server (`server.ts`) runs Next.js and Socket.IO on one port.

```bash
npm ci && npm run build
NODE_ENV=production npm start
```

Set the environment variables above (`AUTH_URL`, `AUTH_TRUST_HOST=true`, Google redirect URI for your domain). Do **not** set `NODE_ENV` or `PORT` in the host's dashboard: the build needs dev dependencies (Tailwind, TypeScript), `npm start` sets production mode itself, and hosts like Render inject `PORT`. The server always binds `0.0.0.0` (override with `BIND_HOST`). Run **one instance** (the bid rate limiter and expiry timer are in-process; correctness does not depend on them, but rate limiting would be per-instance).

### Option B — Vercel (serverless)

Serverless functions can't hold WebSockets, so use Ably:

1. Create an Ably app and copy an API key.
2. Set `NEXT_PUBLIC_REALTIME_PROVIDER=ably` and `ABLY_API_KEY=…` in Vercel.
3. Deploy normally (`next build`; Vercel ignores `server.ts`).

Lot finalization doesn't depend on a server timer: every connected screen asks the server to finalize when its synced countdown reaches zero, and any state read finalizes an expired lot. The compare-and-set guarantees a player is sold once. For multi-instance rate limiting, replace the store in `src/server/rate-limit.ts` with Redis/Upstash.

### MongoDB

The Atlas free tier is enough for typical tournaments. Indexes are declared on the schemas and built automatically on startup. No replica set/transactions are required: consistency relies on atomic single-document compare-and-set and on budgets being derived from player assignments rather than stored counters.

## Project structure

```
server.ts                         custom server (Next + Socket.IO)
src/app/(app)/…                   organizer pages (dashboard, players, teams, categories, auctions)
src/app/(console)/…/control       full-screen organizer control room
src/app/display/[code]            public projector display
src/app/join, src/app/captain     captain PIN login + bidding
src/app/api/…                     route handlers (thin: auth → zod → service)
src/server/models                 Mongoose schemas
src/server/services               business logic: library, auctions, live engine, squads, stats, snapshot
src/server/realtime               publisher (socket.io / ably) + expiry timer
src/lib/auction                   pure rules & stats shared by client and server
src/lib/validators                Zod schemas
src/components                    UI (ui/ primitives, live/, auctions/, squads/, …)
src/hooks, src/stores             data hooks, live connection, Zustand store
tests/                            Vitest suites
scripts/                          seed + in-memory DB
```

## Security notes

- All organizer data is scoped by owner in the service layer; other users get 404s.
- Captain PINs are 6 characters from a 32-symbol alphabet, exchanged for a signed http-only cookie; join attempts are rate-limited; regenerating a PIN invalidates existing captain sessions.
- Public endpoints (display, live state, tick) expose no PINs or private data.
- Inputs are validated and sanitized with Zod; images are restricted to small data URLs or https URLs and served with `nosniff`.
- Secrets live only in server environment variables; the only `NEXT_PUBLIC_` variable is the realtime provider name.

## Copyright

© 2026 Abdullah ([@Programmer-4-life](https://github.com/Programmer-4-life)). All rights reserved. See [LICENSE](LICENSE).

Branding, author name and share-card text live in `src/lib/site.ts`.

