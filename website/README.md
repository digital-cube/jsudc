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

`@jsudc/core` is pinned to an exact version in `package.json`, so npm installs that release
from the registry into `website/node_modules` instead of linking `packages/core` of the
workspace: the Reference documents what is on npm, and moves when the pin does.

## Snippets

Every TypeScript snippet the site shows is a file in `snippets/`. `npm run check:snippets`
compiles them in a scratch project (`.snippets/`) against `@jsudc/*` from npm and runs the
server quick start (the full-stack one too with `SNIPPETS_DATABASE_URL`, a scratch database).
`SNIPPETS_FROM=local` packs `packages/{core,server,react}` of this repository instead: the code
about to be released.

## Generated pages

Two sections are written at build time and are not in git (`.gitignore`):

- **Reference** (`src/content/docs/reference/`): `scripts/gen-reference.mjs` imports the
  installed `@jsudc/core` (pinned in `package.json`) and walks its exported Zod schemas: keys,
  types, optional and default, the constraints `z.toJSONSchema` reports, the JSDoc the package
  ships in `dist/*.js` above every schema and key, the messages of its refinements, and its
  registries (`ACTIONS`, the `filter` builders, `filterableForType`, `RENDERER_NAMES`,
  `SOURCE_KINDS`). Each page states the version it came from. To move the reference to a new
  release, bump `@jsudc/core` and build; nothing is edited by hand.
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
