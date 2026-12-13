# Ranked edition work log

- Verified the clean checkout, GPLv3 license, upstream branch and GitHub identity. Created Endogen/swarm and retained swarmsim/swarm as upstream.
- Reviewed the original landing and drone screens using the Product Design audit. Hatching and its cost took a second screen, and the original table left much of the viewport empty. Planned direct actions with live costs, rates and readable labels.
- Generated art for the homeworld and a 16-cell alien atlas, then compressed both to WebP for the game.
- Isolated the ranked edition from the legacy dependencies. Read the upstream sheet for starting resources, unit costs and the complete production and territory chains. Wrote failing tests, then implemented the shared deterministic simulation. Checked TypeScript and ran the game tests and production dependency audit.
- Wrote HTTP integration tests first, then added hashed browser sessions, SQLite storage, server-derived standings, versioned updates and input validation. Verified two independent sessions, simultaneous requests, rejected scores and a database restart. Extended the economy tests after running mutator. Replaced the coverage dependency with Node's native tool to avoid vulnerable transitive development packages.
