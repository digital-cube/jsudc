# jsudc

UDC (Universal Data Collection) in TypeScript: the protocol, a Node server, a React UI and
a React Native UI as four npm packages, plus the example app that uses them and the website
[jsudc.dev](https://jsudc.dev). A collection is described
by a schema document and a view config (`schema.json`, `view.yaml`); the server serves it
through one generic protocol (`describe`, `list` with server-side filter, sort and paging,
`mutate`, schema edits), and both sides import that protocol from `@jsudc/core`, so it is
declared once.

This repository is the one home of all of it since 0.10.0. It replaces `jsudc-core`,
`jsudc-server`, `jsudc-react`, `jsudc-example` and `jsudc-website`, whose histories were
imported here (`git log --follow` and `git blame` reach their first commits).

## Layout

| Directory | What | npm |
|---|---|---|
| `packages/core` | `@jsudc/core`: envelopes, the filter DSL, schema and view types, row validation, every action payload as Zod schemas, the transport client | [@jsudc/core](https://www.npmjs.com/package/@jsudc/core) |
| `packages/server` | `@jsudc/server`: dispatcher, collection registry, sources (memory, filesystem, http_api, Postgres jsonb and tables, SQLite), the Fastify plugin, the test kit | [@jsudc/server](https://www.npmjs.com/package/@jsudc/server) |
| `packages/react` | `@jsudc/react`: hooks, `<UdcDataView>` and its renderers, the default UI kit, i18n, the compiled stylesheet | [@jsudc/react](https://www.npmjs.com/package/@jsudc/react) |
| `packages/react-native` | `@jsudc/react-native`: the data view and its renderers as native components, the record sheet, the schema editor, expo-router links, theme and i18n, over the headless layer of `@jsudc/react` | [@jsudc/react-native](https://www.npmjs.com/package/@jsudc/react-native) |
| `examples/app` | the example app (not published): `shared`, `backend`, `frontend`, `mobile`, its deploy and its docs; see [examples/app/README.md](examples/app/README.md) | |
| `website` | [jsudc.dev](https://jsudc.dev), Astro + Starlight (not published): its content, the generated Reference, its deploy; see [website/README.md](website/README.md) | |

The four packages share one version and are released together. Each package's README
is what npm shows: [core](packages/core/README.md), [server](packages/server/README.md),
[react](packages/react/README.md), [react-native](packages/react-native/README.md); each
has its `CHANGELOG.md`.

It is one npm workspace: one `package-lock.json`, one `.nvmrc`, one `biome.json`, one
`tsconfig.base.json`. The internal dependencies are plain semver ranges (`^0.10.0`); npm
links them to the workspace because the packages carry that version, so the example
always runs against the code in `packages/`, not against npm. Never use `file:` or
`workspace:` in a `package.json` under `packages/`.

## Requirements

- Node 24 (`.nvmrc`) and the npm that comes with it.
- Postgres 16 for the tests of `@jsudc/server` and of the example's backend, and for the
  example itself: by default the role `jsudc`, password `123`, with `CREATEDB`, on
  localhost. The suites create their databases when they are missing.

## Install, build, check

```sh
cd /home/digital/work/jsudc-monorepo  # or wherever your checkout is
nvm use              # Node 24
npm ci               # one install; also builds core, then server and react (prepare)
npm run build        # core -> server and react -> the example's frontend
npm run lint         # Biome over the whole repository
npm run typecheck    # tsc --noEmit in every workspace
```

## Test

The server's fixture tables and the backend's migrated tables both have a `companies`,
so the two Postgres suites need two databases. A plain `npm test` runs every workspace on
one `TEST_DATABASE_URL` and stops at the backend's migrations (`relation "companies"
already exists`). Run them as CI does:

```sh
TEST_DATABASE_URL=postgresql://jsudc:123@localhost/jsudc_server_test npm test -w @jsudc/server
npm test -w @jsudc/core -w @jsudc/react -w @jsudc/backend -w @jsudc/frontend
npm run check:types -w @jsudc/react   # the published .d.ts as a host sees them
```

One package: `npm test -w @jsudc/core` (or `-w @jsudc/server`, `-w @jsudc/react`,
`-w @jsudc/backend`, `-w @jsudc/frontend`); `typecheck`, `build` and `lint` take `-w`
the same way. The server has more suites (`test:cov`, `test:no-db`, `test:no-pg`,
`test:sqlite`), described in its [README](packages/server/README.md#develop).

## Run the example

```sh
npm run db:setup          # create jsudc and jsudc_test, apply the backend's migrations to both
npm run seed -- --reset   # every database collection: schema revision 1 and its seed rows
npm run dev               # backend on :5100, Vite on :5173
```

Open <http://localhost:5173/udc/companies>. `DATABASE_URL`, `TEST_DATABASE_URL` and
`PORT` (or `examples/app/backend/.env`, see `.env.example`) point the backend elsewhere.

The end-to-end suite (Cypress, several workers) takes minutes; run it with its output in a
log (`.thilo/` is git-ignored):

```sh
mkdir -p .thilo && npm run e2e > .thilo/e2e.log 2>&1
```

In a checkout with a long path (a thilo worktree, for example), give it a short temporary
directory too, `E2E_TMPDIR=$HOME/.cache/jsudc-e2e npm run e2e …`: tsx puts its IPC socket
there, and a Unix socket path longer than about 107 bytes fails with `listen EINVAL`.

Workers, resume, single specs and the `TMPDIR` note are in the example's
[README](examples/app/README.md#end-to-end-tests-cypress), and so are its deploys to
stage and production.

## The website

`website/` is the workspace `jsudc-website`. It pins `@jsudc/core` to an exact version
(`0.5.0` today), so npm installs that release from the registry for it instead of linking
`packages/core`: its Reference section is generated from the installed `@jsudc/core` and
moves only when the pin does. The root `build` does not build it; these do:

```sh
npm run dev:website      # http://localhost:4321
npm run build:website    # website/dist; fails on a broken internal link
npm run check:website    # astro check
npm run check:snippets   # every snippet compiled against @jsudc/* from npm, the quick starts run
SNIPPETS_FROM=local npm run check:snippets   # the same against packages/* of this checkout
```

`build`, `dev` and `check` need the network: they read the npm registry and the packages'
`CHANGELOG.md` on GitHub. Its deploys to stage and production are in
[website/README.md](website/README.md#deploy-stage).

## CI and releases

- [`.github/workflows/ci.yml`](.github/workflows/ci.yml), on every pull request and push
  to `main`: lint, typecheck, build, every workspace's tests on Postgres 16, the server's
  suites again on a `C.UTF-8` database, without a database and without `pg`, the
  example's e2e, and the website's `check`, `build` and `check:snippets`.
- [`.github/workflows/publish.yml`](.github/workflows/publish.yml), on a pushed `v*` tag:
  publishes core, server and react to npm with provenance.
- [docs/RELEASING.md](docs/RELEASING.md): how a release is made, one page.

## License

MIT, per package (`packages/*/LICENSE`) and for the website (`website/LICENSE`).
