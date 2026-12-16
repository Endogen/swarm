# Swarm · Vesper Prime

[Play single player](https://endogen.github.io/swarm/) or run a ranked multiplayer server with Docker. Both editions of this GPLv3 fork of [Swarm Simulator](https://github.com/swarmsim/swarm) use the same unit catalog, React interface and simulation.

![Vesper Prime](public/vesper.webp)

## Single player

[Open Vesper Prime on GitHub Pages](https://endogen.github.io/swarm/). Your browser saves each purchase, ascension and name change automatically. When you return, your colony earns production for the time you were away. Lifetime biomass appears alongside swarm size.

Use the same browser profile and URL to resume. **Clearing site data deletes your colony.** Private windows may discard saves when closed. This edition has no server rankings or cross-device sync. Your local colony and ranked saves are independent.

### Back up or move a colony

1. Open **Settings → Colony backup → Export save** to download a dated JSON file.
2. On the destination browser, export its current colony first if you want to keep it. Then open **Settings → Colony backup → Import save** and select the file.
3. Check the player name, save date, lifetime biomass and ascensions. Choose **Replace save** to restore the colony or **Cancel** to keep playing the current one.

The colony earns production for the time since export. Browser preferences stay on each device. The two copies progress independently.

If a backup is ahead of this device’s clock, the preview warns you. **Replace save** keeps the saved resources, shifts activity times by the clock difference and resumes production immediately. If your local clock moves backward, use **Adjust time** to resume or wait for the clock to catch up.

If a local save cannot be read, **Recover your colony** lets you download the original data before you import a valid backup or confirm a reset. Canceling leaves the original data in place. Recovery checks for changes from other tabs before replacing anything.

### Start over

Open **Settings → Reset save**. Check the player name in the warning. **Cancel** keeps your colony. **Delete and restart** permanently replaces the local save with a new colony named Nova, including a fresh start for lifetime biomass and ascensions. Export a backup first if you want to play the old colony again. Your browser preferences and ranked game stay intact.

## Run multiplayer locally

With Docker Compose, run the following command at the repository root.

```sh
docker compose up --build -d
```

Open [the colony](http://localhost:2015). To choose another host port, set `PORT` before starting Compose. The named volume `colonies` keeps saves across container replacements.

For local development with Node.js 24.12 or later and npm, run the following commands at the root.

```sh
npm ci
npm test
npm start
```

The start command builds the frontend and serves it with the API on [127.0.0.1:2015](http://127.0.0.1:2015). Rebuild with `npm run build` and refresh after client changes. Restart for server changes. Both editions share the root [package.json](package.json) and [lockfile](package-lock.json).

## Start a swarm

1. Hatch drones. Each costs 10 biomass and one larva. Select Max to spend all available resources on the chosen unit.
2. Grow to 100 drones and save 810 biomass and one larva for a queen. The queen consumes those drones and produces two new drones per second. Higher tiers appear as their predecessors grow.
3. Hatch swarmlings for territory. Structures increase larva production and generate energy. Upgrades multiply output. Ascend at 1,000 energy to reset the colony and double production permanently.
4. Open Settings to set your public name, language, sound, animations and beginner hints. Short hints teach the basics during play and stop once you have learned them. The game also works with reduced motion and without WebGL.

The game is available in English and German. It follows the browser's preferred languages and falls back to English. A language chosen in Settings is saved in the browser and takes precedence. To add a language, copy [src/locales/de.ts](src/locales/de.ts), translate it and register it in [src/i18n.ts](src/i18n.ts). The type check reports missing keys.

## Compare players in multiplayer

The leaderboard refreshes every five seconds while open and shows the top 50 players plus your own row. Server rank uses lifetime harvested biomass, including production while away. Spending and ascension keep that total intact. Select another metric to rank by swarm size, biomass per second, territory, energy or ascensions. Search keeps the original rank. Select another player for a side-by-side comparison including available stock, unit counts, buildings and upgrades.

A new browser profile creates a colony on its first visit. The server stores the save and identifies the browser with a one-year HTTP-only cookie. All players on the same server can see names and current colony statistics. Only browsers signed into a colony can read its activity log.

### Play the same ranked colony on another device

1. On a device that already has the colony, open **Settings → Create code**.
2. On the other device, open the **same multiplayer server** and choose **Settings → Enter code**. If that browser is already linked to a different colony, sign out there first.
3. Enter the code and select **Sign in** within five minutes. Each code works once. Creating a new one cancels the previous one. While open, the dialog checks every five seconds and when you return to the tab. It hides used, replaced and revoked codes.

If the network has reached its limit for new colonies, choose **Enter code** directly on the startup screen. You can link an existing colony without registering a new one. **Retry registration** checks whether the network can create a new colony again.

Keep the code private. Anyone who uses it can play and change your colony. Both devices share one save and leaderboard entry. Changes normally appear within five seconds. If an order conflicts with another device's purchase, check the refreshed prices and try again. Settings follows remote name changes until you start editing. If another device renames the colony while you edit, **Use current name** discards your draft and loads the saved name.

**Sign out** on a linked device to return to its previous colony if its original cookie is still present. **Sign out other devices** in the original browser disconnects every linked device and cancels any pending code. Keep at least one browser signed in. If all cookies expire or are cleared, there is no account recovery.

The GitHub Pages edition remains local. Use [Colony backup](#back-up-or-move-a-colony) to move a solo save.

## Build and publish single player

After running `npm ci`, build the static site from the repository root.

```sh
npm run build:solo
```

The static output goes to `dist-solo` with the project base path `/swarm/`. Serve that directory at `/swarm/` over HTTPS or localhost. The [Pages workflow](.github/workflows/pages.yml) tests and publishes this directory on pushes to `main` in `Endogen/swarm`. You can also run it manually from Actions. The default `npm run build`, `npm start` and Docker commands still build or serve ranked multiplayer using `dist`.

## Run a server

**Upgrading an existing server** — Compose reuses the `colonies` volume automatically. For a custom Docker mount, use `/app/data` as the container path. For a direct Node installation using the previous default location, stop the old server and move the entire `colony/data` directory to `data` at the repository root before starting the new version. If you already set `DATA_DIR`, keep it pointed at the same database directory.

- Use one Node process per database. For direct Node hosting, `HOST` defaults to loopback, `PORT` to 2015 and `DATA_DIR` to `data` when launched from the root scripts. Compose listens on all interfaces by default.
- Put public deployments behind HTTPS and set `SECURE_COOKIE=1`. Set `TRUST_PROXY` to your trusted proxy address or subnet when applicable. Leave it unset for direct connections. Rate limits use the client IP. Behind a proxy without `TRUST_PROXY`, every player shares one limit of 600 requests per minute, enough for only about 25 players.
- Back up the data directory with the service stopped, or use SQLite's online backup facility. Avoid removing the Docker volume when upgrading.
- Game actions use a revision check. The server computes production and costs from elapsed server time and rejects stale or unaffordable actions. Clients cannot post a score. Guest players can create multiple colonies, up to 30 new colonies per IP per hour.
- Sign-in accepts up to 10 attempts per IP per minute. The server stores hashes of the codes and device tokens in SQLite. Each database creates a persistent cookie namespace so independent servers on the same hostname can coexist across ports. On upgrade, the server recognizes valid original and linked cookies and issues scoped replacements automatically. A database copy keeps the same namespace. A linked session expires after one year or on sign-out.
- Every colony's public state is held in memory. Standings are recomputed at most every two seconds, not on each purchase. Servers with more than 2,000 colonies recompute them in slices between requests, serving the previous standings meanwhile. The server compresses responses and caches fingerprinted assets for a year. A load test on one process handled 100,000 colonies with 2,000 players active at once, with a median response under 5 ms and no errors. Memory use is roughly 6 KiB per colony.
- Stocks and lifetime harvest cap at 1e200. Structures, upgrades and ascensions cap at 100 levels. Large values use floating-point arithmetic.

## Scope and credits

The [shared catalog](game/catalog.ts) contains all 20 worker tiers, 11 territory tiers and starting resources from the [original Swarm Simulator data](https://github.com/Endogen/swarm/blob/52bb61d04d71d8f75884d814424097e500f7d25c/tables/src/spreadsheet/original-data.json). Both editions call meat biomass and share objectives, structures, upgrades and ascension rules. Neither edition imports classic saves.

Original game by Evan Rosson and contributors. Distributed under [GPLv3](LICENSE). The scene and portraits use original generated artwork. Fonts are Inter and Space Grotesk from Fontsource. Icons are from Tabler and Lucide.

See the [work log](WORKLOG.md) for changes and verification.
