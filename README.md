# The Last Wick

A co-op browser game for 2 to 4 players. The world is living grey ink; the team carries one shared lantern, and where it shines, colour blooms like wet watercolour. Relight the Great Beacon at the end of each region, together.

**Play:** https://the-last-wick.vercel.app

![The landing page: colour blooming over an ink landscape](docs/landing.jpg)

| | |
| --- | --- |
| ![Ink Forest](docs/forest.jpg) | ![Hauling a bridge together in the Drowned Library](docs/library.jpg) |
| ![Tallow stands still while somebody faces him](docs/tallow.jpg) | ![A throw aimed at a friend](docs/throw.jpg) |
| ![Tallow drags a keeper away during the chase](docs/chase.jpg) | ![Only the keeper at the tablet can read the signs](docs/stones.jpg) |
| ![Choosing a gift at the fire](docs/gifts.jpg) | ![The last meeting in the Wax Cellar](docs/cellar.jpg) |
| ![The Unlit Moth on the Glass Mountain](docs/mountain.jpg) | ![The lobby when everyone is ready](docs/lobby.jpg) |

- One lantern. Whoever holds it is slow and cannot gather, but can focus a beam. Pass it, throw it, set it down.
- Outside the light you fade in about 8 seconds and become a wisp. Friends bring you back by carrying the light to where you fell.
- **Tallow**, the first keeper, hunts you. He only moves when nobody is looking at him, so somebody always has to.
- Sometimes he walks behind one keeper, and only the others can see him: shout. Once a night he runs, looking no longer helps, and everybody has to run too. Whoever he grabs is dragged off, and can be pulled back.
- **Be Tallow:** with three or four players, one friend can play him.
- False friends wear your teammates' shapes but stay grey in the light. Hands wait in dark puddles. If you are caught, a friend pulls you free.
- Throw the lantern well: catches between friends build warmth, and a catch timed to the moment steadies the flame. A catch gives a burst of speed, and a thrown lantern goes straight through monsters.
- The holder can spend fuel on a flash that stuns everything near and frees whoever is held. The flame itself is alive: it shivers near Tallow, leans toward secrets and cheers catches.
- Three times a run the team votes on a gift at a campfire. Side rooms hold more gifts and coloured flames.
- Every run draws its own omen, and 35 hidden memories tell what happened to Tallow. Read them in the journal.
- Eight stretches per run, drawn from nine kinds, and none can be solved by one keeper alone. Then a boss.
- Five regions: Ink Forest, Drowned Library, Glass Mountain, Hushed Carnival, Wax Cellar. Layouts change with every run.
- Four roles: Ember, Weaver, Warden, Moth. Missing roles are made up for in teams of 2 and 3.
- Nine hats and five kinds of lantern glass to earn. They change nothing but how you look.
- Learn in the 80-second lesson, or practise alone with bot echoes.

## Setup

You need Node 22 or newer, pnpm 10 and a Postgres database (a free Neon branch works).

```sh
pnpm install
cp .env.example apps/web/.env.local                             # fill in DATABASE_URL and SHARED_SECRET
cp apps/realtime/.dev.vars.example apps/realtime/.dev.vars      # same SHARED_SECRET
pnpm --filter web db:migrate
pnpm dev                                                        # web on :3100, game server on :8787
```

Open http://127.0.0.1:3100 in two windows. Add `?lag=150` to a room address to feel 150 ms of extra delay.

| Command | What it does |
| --- | --- |
| `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` | The checks CI runs |
| `pnpm e2e` | Playwright: rooms, joining, dropping, reconnecting, full runs |
| `pnpm sim 14 forest -v` | Plays full bot runs offline to check balance |
| `pnpm exec tsx scripts/bots.ts --web URL --rt URL --n 3 --region library` | Bots play a real run over the network. Add `--lose`, `--drop` or `--hunt` (the last bot plays Tallow) |
| `node scripts/stage.mjs OUT "Wax Cellar" boss,follow` | Sets up single situations in a practice run and photographs them |

## Architecture

```
apps/web         Next.js on Vercel: pages, guest passes, saving runs, the ledger. Also the Phaser client.
apps/realtime    Cloudflare Worker. One SQLite-backed Durable Object per room.
packages/shared  Game rules, level generator, bots, protocol, signatures. Used by both, and by the tests.
```

**The rules run in one place.** `packages/shared/src/sim.ts` advances the world 20 times a second. The Durable Object runs it for online rooms, and the browser runs the same file for practice and the lesson. Clients send only inputs. Movement, fuel, fading, shadows and results are decided by the server.

**Smooth under lag.** The client predicts its own movement with the server's movement code, replays unacknowledged input when a snapshot arrives, and eases out any difference. Everything else is interpolated about 110 ms in the past.

**The ink.** `apps/web/src/ink/glsl.ts` holds two shader passes. The first keeps a low-resolution memory of where light has been, wicks it outward with ragged edges, and drains it over a few seconds. The second draws the scene as grey ink and as watercolour and lets that memory choose. The game and every menu share it. All art is drawn in code, and all sound is synthesised.

**Trust.** Guest passes are signed by the web app and checked by the game server. Finished runs are signed by the game server and checked by the web app, so a browser cannot post a score. Every message is validated and rate-limited.

**Reconnecting.** A seat is kept for 60 seconds. The lantern drops safely as soon as its holder disconnects. After a minute an echo (a bot) takes over so the others can finish, and the player can still come back. Empty rooms stop simulating at once and are deleted after a minute. Running games are saved at each obstacle and every 30 seconds, so a server restart does not end them.

**Getting through blocked networks.** Some internet providers cut browser connections to `workers.dev`, because Cloudflare turns on Encrypted Client Hello there. The game tries the direct line first. If it does not open, it switches at once to a relay at `/api/relay/CODE`, a WebSocket function on our own address that passes messages along unread. Free relays last five minutes, so the browser quietly moves to a fresh one after four and a half. Creating and finding rooms always goes through our own address.

**Database.** Neon is written once, at the end of a run. During play it is never touched.

## Deployment

- **Web:** Vercel builds `apps/web` from `main`. Set `DATABASE_URL`, `SHARED_SECRET`, `NEXT_PUBLIC_REALTIME_URL` and `NEXT_PUBLIC_SITE_URL`.
- **Game server:** GitHub Actions deploys it from `main` once every check passes. It needs the repository secrets `CLOUDFLARE_API_TOKEN` (permissions: Workers Scripts edit, Account Settings read) and `CLOUDFLARE_ACCOUNT_ID`. Without the token that step skips itself and says so. To deploy by hand: `pnpm --filter realtime run deploy`. The first time, also run `wrangler secret put SHARED_SECRET` with the same value the web app uses.
- **Origins:** the addresses allowed to talk to the game server are in `apps/realtime/wrangler.jsonc`.
- **Schema changes:** `pnpm --filter web db:generate`, then `db:migrate` against production.
- Change `PROTOCOL_VERSION` when messages or the level generator change. Old tabs are then asked to reload.

## Free-tier limits

Checked against the official docs on 30 December 2026. Nothing here needs a paid plan.

| Service | Limit that matters | When it is reached |
| --- | --- | --- |
| Cloudflare Workers Free | 100,000 Durable Object requests a day (20 incoming WebSocket messages count as 1), 13,000 GB-s a day | Rooms fail until 00:00 UTC |
| Vercel Hobby | 100 GB transfer, 1M function calls, 4 CPU-hours a month. Personal, non-commercial use only | The feature pauses, for up to 30 days |
| Neon Free | 1 GB storage, 100 compute-hours, 5 GB transfer a month | Compute stops until the next month. The game stays playable, but runs are not saved |

**How many matches a day?** Clients send at most 10 messages a second each, and none while standing still.

- Requests: 4 players x 10 messages x 900 s / 20 = 1,800 per 15-minute run, so about **55 four-player runs a day** at worst.
- Time: a room uses 0.128 GB. 13,000 GB-s is about 28 hours of open rooms, or about **85 runs a day** at 20 minutes each, lobby included.

Relayed players also use Vercel's memory allowance: 360 GB-hours a month is about 180 hours of relay time if nobody shares a function, and more when players do.

So plan for roughly **55 to 85 matches a day**. The smaller number of the two always applies.

## Credits and licence

See [CREDITS.md](CREDITS.md). Design choices are explained in [DECISIONS.md](DECISIONS.md).
