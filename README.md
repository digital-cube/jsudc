# jsudc

One npm workspace (Node 24, see `.nvmrc`):

| Directory | Package |
|---|---|
| `packages/core` | `@jsudc/core` |
| `packages/server` | `@jsudc/server` |
| `packages/react` | `@jsudc/react` |
| `examples/app` | the example app: `shared`, `backend`, `frontend` ([README](examples/app/README.md)) |

```sh
npm ci              # one install, one package-lock.json; builds core, then server and react
npm run build       # core -> server and react -> the example's frontend
npm run lint        # Biome, one root biome.json
npm run typecheck   # tsc --noEmit in every workspace
npm test            # Vitest in every workspace (server and backend need Postgres 16)
npm run e2e         # the example's Cypress suite (examples/app/scripts/e2e.mjs)
```

One package: `npm run test -w @jsudc/core` (or `-w @jsudc/server`, `-w @jsudc/react`,
`-w @jsudc/backend`, `-w @jsudc/frontend`); the same works for `typecheck`, and for
`build` and `lint` of the three libraries. The example's scripts (`dev`, `db:setup`, `seed`, `e2e`) are root scripts and work
from `examples/app` too.

The internal dependencies are plain semver ranges (`^0.10.0`); npm links them to the
workspace because the packages carry that version. Never use `file:` or `workspace:` in a
`package.json` under `packages/`.
