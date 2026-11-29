# jsudc-website

The website of the jsudc libraries, [`@jsudc/core`](https://github.com/digital-cube/jsudc/tree/main/packages/core),
[`@jsudc/server`](https://github.com/digital-cube/jsudc/tree/main/packages/server) and
[`@jsudc/react`](https://github.com/digital-cube/jsudc/tree/main/packages/react): **jsudc.dev**.
It is the `website/` directory and the npm workspace `jsudc-website` of
[digital-cube/jsudc](https://github.com/digital-cube/jsudc), whose `.nvmrc`, `biome.json` and
`package-lock.json` it uses; until the import it was its own repository, `digital-cube/jsudc-website`.

Astro + Starlight, MDX content under `src/content/docs` (the sidebar follows the
directory tree), Pagefind search, dark and light themes from the library's own
tokens (`src/styles/theme.css`).

From the root of the repository:

```sh
nvm use                  # Node from the root .nvmrc
npm ci                   # one install for the whole workspace
npm run dev:website      # http://localhost:4321
npm run build:website    # website/dist, fails on a broken internal link
npm run check:website    # astro check
npm run check:snippets   # see Snippets below
npm run lint             # Biome over the whole repository, website/ included
```

In `website/` the same scripts run as `npm run dev`, `build`, `check`, `check:snippets`,
`preview` (serves `dist/`) and `gen` (the generated pages alone; dev, build and check run it
first).

`@jsudc/core` is a dependency with the same semver range the other workspaces use
(`^0.10.0`), so npm links `packages/core` of this checkout into `node_modules`: the Reference
documents the core the site lives beside, and a change to its schemas shows on the site in the
same pull request. The root `prepare` builds the three packages' `dist` on `npm ci`; the
generators read that build, so `gen` (and `dev`, `build` and `check`, which run it) needs
`npm ci` or `npm run build:packages` at the root first. After editing `packages/core`, rebuild it
(`npm run build -w @jsudc/core`) before `npm run gen`.

## Snippets

Every TypeScript snippet the site shows is a file in `snippets/`. `npm run check:snippets`
compiles them in a scratch project (`.snippets/`) against `@jsudc/*` and runs the server quick
start (the full-stack one too with `SNIPPETS_DATABASE_URL`, a scratch database). Where the
packages come from:

- `SNIPPETS_FROM=local` packs `packages/{core,server,react}` of this repository: the code about
  to be released. CI runs this mode, so a pull request that changes an API the docs show fails
  there before a release.
- `SNIPPETS_FROM=npm` (the default) installs the latest release from npm: what a reader who
  follows the docs installs.

## Generated pages

Two sections are written at build time and are not in git (`.gitignore`):

- **Reference** (`src/content/docs/reference/`): `scripts/gen-reference.mjs` imports
  `@jsudc/core` (the workspace's `packages/core`, as built) and walks its exported Zod schemas: keys,
  types, optional and default, the constraints `z.toJSONSchema` reports, the JSDoc the package
  ships in `dist/*.js` above every schema and key, the messages of its refinements, and its
  registries (`ACTIONS`, the `filter` builders, `filterableForType`, `RENDERER_NAMES`,
  `SOURCE_KINDS`, and which `view.yaml` keys hold each renderer's block). Each page states the
  version it came from. The pages follow the package: nothing is edited by hand.
- **Changelogs and versions** (`src/content/docs/packages/changelogs/`,
  `src/generated/packages.json`): `scripts/gen-packages.mjs` reads
  `https://registry.npmjs.org/@jsudc%2F<name>` and each repository's `CHANGELOG.md` at the tag of
  the version on npm. It needs the network; a registry or GitHub that does not answer fails the
  build.

## Screenshots

The home page's renderer strip and the Examples pages are real screenshots of the live example
(<https://examples.stage.jsudc.dev>), light and dark: one per view into
`src/assets/renderers/`, one per example route into `src/assets/examples/`:

```sh
npx playwright install chromium   # once (or SHOTS_CHANNEL=chrome for the installed Chrome)
npm run shots                     # every shot
npm run shots -- default-kit brand-restyle examples-page   # the Examples pages only
SHOTS_BASE=http://localhost:5173 npm run shots   # against a local example
```

## Deploy: stage

<https://stage.jsudc.dev> is static files served by nginx on the VM of the live
example (igor.digitalcube.work; TLS ends at the edge in front of it). On that VM,
from any copy of this repository:

```sh
website/deploy/stage.sh --install   # once: links website/deploy/nginx/stage.jsudc.dev.conf into sites-enabled, reloads nginx, deploys
website/deploy/stage.sh             # every deploy: builds origin/main of digital-cube/jsudc and swaps it in
```

It fetches the monorepo into `/home/digital/sites/stage.jsudc.dev/src`, runs `npm ci` at
its root and the build in `website/` with `SITE_URL=https://stage.jsudc.dev`, copies
`website/dist` to `releases/<short sha>`, repoints the `current` symlink nginx serves,
keeps the last three releases and fails unless the site answers. Re-running it with
nothing new rebuilds nothing. `website/deploy/stage.sh --help` has the options.

The build reads two variables (`src/site.mjs`): `SITE_URL`, the site's own origin
(default `https://jsudc.dev`), and `EXAMPLE_URL`, where every live-example link
points (default `https://examples.jsudc.dev`; `stage.sh` passes
`https://examples.stage.jsudc.dev`).

## Deploy: production

<https://jsudc.dev> (and `www.jsudc.dev`, a 301 to it) is static files served by
nginx on `digitalcube-production-websites` (hetzner2), next to the production
example; TLS ends at the edge in front of it. On that VM, as `digital`:

```sh
website/deploy/prod.sh --install   # once: links website/deploy/nginx/jsudc.dev.conf over the "coming soon" vhost, reloads nginx, deploys
website/deploy/prod.sh             # every deploy: builds origin/main of digital-cube/jsudc and swaps it in
website/deploy/prod.sh --ref <sha> # a rollback or a pinned build
```

The same build-and-swap as stage, in `/home/digital/sites/jsudc.dev`, with
`SITE_URL=https://jsudc.dev` and `EXAMPLE_URL=https://examples.jsudc.dev`. It
refuses another host, another user and root, and fails unless the built home page
(its canonical URL and the example links), the 404, the `www` redirect and
`https://jsudc.dev/` through the edge all answer. `website/deploy/prod.sh --help` has
the options. The first run can be a copy: `scp website/deploy/prod.sh
digitalcube-production-websites:/tmp/ && ssh digitalcube-production-websites
/tmp/prod.sh`.

Both scripts migrate a `src/` that is still a clone of the old `digital-cube/jsudc-website`
on their first run, and both rehearse in a scratch directory with `--rehearse <dir>`:
[DEPLOY.md](DEPLOY.md).

## Licence

MIT, see [LICENSE](LICENSE).
