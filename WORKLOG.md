# Ranked edition work log

- Verified the clean checkout, GPLv3 license, upstream branch and GitHub identity. Created Endogen/swarm and retained swarmsim/swarm as upstream.
- Reviewed the original landing and drone screens using the Product Design audit. Hatching and its cost took a second screen, and the original table left much of the viewport empty. Planned direct actions with live costs, rates and readable labels.
- Generated art for the homeworld and a 16-cell alien atlas, then compressed both to WebP for the game.
- Isolated the ranked edition from the legacy dependencies. Read the upstream sheet for starting resources, unit costs and the complete production and territory chains. Wrote failing tests, then implemented the shared deterministic simulation. Checked TypeScript and ran the game tests and production dependency audit.
- Wrote HTTP integration tests first, then added hashed browser sessions, SQLite storage, server-derived standings, versioned updates and input validation. Verified two independent sessions, simultaneous requests, rejected scores and a database restart. Extended the economy tests after running mutator. Replaced the coverage dependency with Node's native tool to avoid vulnerable transitive development packages.
- Tested ranking and number formatting, then built the responsive colony, evolution and comparison views with local fonts, generated artwork and a lazy Three.js scene. Checked the rendered game in the in-app browser, including bulk hatching, building a hatchery, server saves, settings, evolution, phone layout and motion. Ran crapper and dryer to locate test gaps and duplication.
- Verified Docker with two API players and a third browser player. Saw the correct ranks after a container rebuild and watched the comparison update on desktop and phone. Changed background sync to request a compact rank and only download full standings in the dashboard. Added component tests for comparison, settings, orders, animation instance limits and the WebGL fallback.
- Split components based on crapper results, consolidated structure rates and polling, reran coverage and checked for duplicate code. Confirmed no extra Git worktrees need cleanup.
- Made the ranked game the default Docker and npm target. Kept classic tooling under explicit commands, disabled upstream publishing in forks and configured CI to run tests, build and package the ranked edition. Documented startup, session limits, ranking, backup and deployment.
- Verified 12 Node tests and five UI tests, a production build, zero npm audit findings in the ranked package, no dryer candidates, a peak crapper score of 9.2 and 64/64 killed mutations in the economy model. Reviewed the Git diff and confirmed the fork owner, parent and remote before publishing.
- Published to Endogen/swarm and matched the remote commit to the local branch. Rebuilt Docker with the final code and confirmed that a fourth session saw the previous players in order. Added a manual CI trigger because no run appeared on the initial fork push.
- GitHub Actions passed the clean installation, tests, production build and Docker build. Updated checkout and setup-node after the runner flagged their older runtime. Removed the temporary Compose project and its isolated test volume. Left the local preview running.

## Verified bug review · 2026-12-14

- Fetched the fork and confirmed a clean checkout at e36c20c. Reviewed ranked gameplay, server, UI, hints, translations and tests. The original 25 tests passed.
- Reproduced undercounted decimals, missing suffixes and rounded-up scientific values in the formatter. Added failing tests before changing magnitude selection and decimal truncation. All four rank tests and the type check passed.
- Verified two API requests that returned HTTP 500 and added regressions. Restrict ranking keys to actual metrics and preserve client error codes from the JSON parser. Replayed the requests and checked unchanged revisions.
- Reproduced a hatch at 100 quadrillion drones that spent resources and logged an order without increasing the stock. The shared quote now blocks such orders and the UI explains why in both languages. Checked a larger batch still works.
