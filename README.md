# Swarm · Vesper Prime

Build an alien colony and compare it with every other colony on your server. This GPLv3 fork of [Swarm Simulator](https://github.com/swarmsim/swarm) adds a server-run ranked edition. It uses the original unit spreadsheet, React, Three.js and SQLite.

![Vesper Prime](colony/public/vesper.webp)

## Play locally

With Docker Compose, run the following command at the repository root.

```sh
docker compose up --build -d
```

Open [the colony](http://localhost:2015). To choose another host port, set `PORT` before starting Compose. The named volume `colonies` keeps saves across container replacements.

For local development with Node.js 24.12 or later and npm, run the following commands at the root.

```sh
npm ci --prefix colony
npm test
npm start
```

The start command builds the frontend and serves it with the API on [127.0.0.1:2015](http://127.0.0.1:2015). Rebuild with `npm run build` and refresh after client changes. Restart for server changes. The ranked dependencies and lockfile are in [colony](colony). The root also retains classic development tools.

## Start a swarm

1. Hatch drones. Each costs 10 biomass and one larva. Select Max to spend all available resources on the chosen unit.
2. Grow to 100 drones and save 810 biomass and one larva for a queen. The queen consumes those drones and produces two new drones per second. Higher tiers appear as their predecessors grow.
3. Hatch swarmlings for territory. Structures increase larva production and generate energy. Upgrades multiply output. Ascend at 1,000 energy to reset the colony and double production permanently.
4. Open Settings to set your public name, language, sound, animations and beginner hints. Short hints teach the basics during play and stop once you have learned them. The game also works with reduced motion and without WebGL.

The game is available in English and German. It follows the browser's preferred languages and falls back to English. A language chosen in Settings is saved in the browser and takes precedence. To add a language, copy [colony/src/locales/de.ts](colony/src/locales/de.ts), translate it and register it in [colony/src/i18n.ts](colony/src/i18n.ts). The type check reports missing keys.

## Compare players

The leaderboard refreshes every five seconds while open and shows the top 50 players plus your own row. Server rank uses lifetime harvested biomass, including production while away. Spending and ascension keep that total intact. Select another metric to rank by swarm size, biomass per second, territory, energy or ascensions. Search keeps the original rank. Select another player for a side-by-side comparison including available stock, unit counts, buildings and upgrades.

A new browser profile creates a new colony on its first visit. The server stores its save. A one-year HTTP-only cookie identifies the player. **Clearing or losing that cookie loses access to the colony.** There is no account recovery or cross-device sign-in. Use a second browser profile to test another player. All players on the same server can see names and current colony statistics. The activity log stays private.

## Can I use GitHub Pages?

[GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) serves static files. The ranked game starts by calling `POST /api/session`. Node.js runs the simulation, saves progress in SQLite and calculates the leaderboard. For the full game, use the Docker Compose setup above on a host with persistent storage and serve the frontend and API together over HTTPS.

For a frontend hosted at `https://endogen.github.io/swarm/`, [Vite's base path](https://vite.dev/guide/static-deploy.html#github-pages) would be `/swarm/`. This fixes asset URLs only. A split deployment would also need a separately hosted API, a configurable API URL and support for credentialed requests between the two origins. A Pages-only edition would need browser saves and local gameplay without server rankings.

## Run a server

- Use one Node process per database. For direct Node hosting, `HOST` defaults to loopback, `PORT` to 2015 and `DATA_DIR` to `colony/data` when launched from the root scripts. Compose listens on all interfaces by default.
- Put public deployments behind HTTPS and set `SECURE_COOKIE=1`. Set `TRUST_PROXY` to your trusted proxy address or subnet when applicable. Leave it unset for direct connections. Rate limits use the client IP. Behind a proxy without `TRUST_PROXY`, every player shares one limit of 600 requests per minute, enough for only about 25 players.
- Back up the data directory with the service stopped, or use SQLite's online backup facility. Avoid removing the Docker volume when upgrading.
- Game actions use a revision check. The server computes production and costs from elapsed server time and rejects stale or unaffordable actions. Clients cannot post a score. Guest players can create multiple colonies, up to 30 new colonies per IP per hour.
- Every colony's public state is held in memory. Standings are recomputed at most every two seconds, not on each purchase. Servers with more than 2,000 colonies recompute them in slices between requests, serving the previous standings meanwhile. The server compresses responses and caches fingerprinted assets for a year. A load test on one process handled 100,000 colonies with 2,000 players active at once, with a median response under 5 ms and no errors. Memory use is roughly 6 KiB per colony.
- Stocks and lifetime harvest cap at 1e200. Structures, upgrades and ascensions cap at 100 levels. Large values use floating-point arithmetic.

## Scope and credits

The ranked edition uses all 20 worker tiers and 11 territory tiers from [the original tables](tables/src/spreadsheet/original-data.json). It calls meat biomass and has its own objectives, structures, upgrades and ascension rules. It starts fresh and does not import classic saves. Classic achievements, spells, mutations, purchases and external account services remain in the original code.

See the [classic project notes](CLASSIC.md), [classic development instructions](CONTRIBUTING.md) and [work log](WORKLOG.md). The original AngularJS and CoffeeScript app is preserved under `swarmsim-coffee` with `Dockerfile.classic` and the `classic:*` scripts.

Original game by Evan Rosson and contributors. Distributed under [GPLv3](LICENSE). The new scene and texture atlas use original generated artwork. Fonts are Inter and Space Grotesk from Fontsource. Icons are from Tabler and Lucide.
