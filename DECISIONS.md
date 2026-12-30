# Decisions

| Decision | Why |
| --- | --- |
| **Phaser 3.90 rather than 4** | The ink effect needs its own ping-pong buffers inside the camera pipeline. Phaser 3's pipeline API for that is stable and documented. |
| **One simulation for server, practice, lesson and tests** | A rule can only be right or wrong in one place. It also makes practice free: it never touches the server. |
| **Fixed 20 Hz steps, one snapshot per step** | Outgoing WebSocket messages are free on Cloudflare, so snapshots favour smoothness. Measured in production: 50 ms median, under 60 ms at the 95th percentile. |
| **Commands sent in pairs, none while idle** | Incoming messages are the tightest free limit. This gives about 55 four-player runs a day at worst. |
| **WebSocket hibernation in the lobby** | An idle lobby costs no compute time. |
| **Free-plan CPU measured first** | The docs disagree on whether free Durable Objects get 10 ms or 30 s per call. The first deployment was a four-player run under load: no call was cut off, and an average step costs about 0.2 ms. |
| **A run is one region: seven obstacles and a finale** | Fits 10 to 15 minutes for people. Bots that know the way need 3 to 5. |
| **Every sealed way needs parts from the dark first** | It keeps the core choice, risk or safety, in every section rather than only at bridges. |
| **An uncaught lantern drifts back** | It makes relay throws a two-person job, and nobody can strand the team by throwing it away. |
| **Footprint stones, ropes and bells sit closer together for two players** | One of the two always holds the light. Simulation showed the walk plus the hold took 7.7 of the 8 seconds before fading. |
| **Wisps fly freely, and revival is at the place they fell** | Scouting is useful, and the choice to go back for someone stays with the team. |
| **Echoes replace players who do not return** | Otherwise a two-player run would be impossible to finish after one leaves. Runs with fewer than two people at the end are not saved. |
| **Stateless signed guest passes** | No sign-up and no database write before a run ends. |
| **Room codes use the plain typeface** | Blackletter X and J are hard to tell apart, and codes are read aloud. |
| **Codes avoid I, L and O** | They are easily misread. |
| **Relay as a fallback, not the main line** | On one tested network 23 of 24 direct browser connections were reset within 30 ms, well before Cloudflare could have answered. The relay fixes that, but a direct line is faster and uses no Vercel allowance. |
| **Neon `dev` branch for local work** | Test runs never reach the public ledger. |
| **Called The Last Wick** | The working title, Lantern Keepers, is already used by another game at `lantern-keepers.vercel.app`. The players are still keepers. |
| **TypeScript 6** | The newest version that `typescript-eslint` supports. |
| **Tallow is watched, not fought** | A hunter that freezes while looked at gives every player a job the others depend on, and needs no new button: it uses the aim everyone already has. |
| **He takes one keeper, then leaves** | Being caught must hurt without ending the run. |
| **A false friend stays grey** | Colour means life everywhere in this game, so the tell needs no explanation. It also has no role mark, which works for colour-blind players. |
| **Hands grab only outside the light** | The danger follows the central rule. A lit puddle is safe to walk over. |
| **Warmth gives no free fuel** | Passing back and forth on the spot would otherwise feed the lantern for ever. It widens the light and slows the burn instead. |
| **A gentle setting for scares** | It keeps the monsters and removes the sudden face and loud stings. Reduced motion does the same. |
