# Deploying jsudc.dev

The site is static files served by nginx, built from the monorepo
[digital-cube/jsudc](https://github.com/digital-cube/jsudc) (`website/`):

| Site | VM | Script | Root on the VM |
|---|---|---|---|
| <https://stage.jsudc.dev> | the live example's VM (igor.digitalcube.work) | `website/deploy/stage.sh` | `/home/digital/sites/stage.jsudc.dev` |
| <https://jsudc.dev> (and `www.`, a 301) | `digitalcube-production-websites` (hetzner2) | `website/deploy/prod.sh` | `/home/digital/sites/jsudc.dev` |

Both do the same build-and-swap: fetch the monorepo into `src/`, check out
`origin/main` (stage: `origin/<branch>`, default `main`), `npm ci` at the repository
root, `npm run build` in `website/`, copy `website/dist` to `releases/<short sha>`,
repoint `current` (what nginx serves) in one rename, keep the last three releases,
then check the site through nginx and through the edge. The vhosts are
`website/deploy/nginx/*.conf`, linked from `src/website/deploy/nginx/`. The
README's _Deploy_ sections have the commands; `--help` has every option.

## The move from digital-cube/jsudc-website (once per VM)

Until the import into the monorepo, `src/` on both VMs was a clone of
`digital-cube/jsudc-website`. The first run of the new script on such a VM
migrates it before it builds:

1. a fresh clone of `digital-cube/jsudc` in `src.new/`, checked for the ref and the
   vhost (nothing old is touched if that fails);
2. `src/` → `src.jsudc-website-<sha>` (kept: the rollback), `src.new/` → `src/`;
3. the vhost link re-pointed at `src/website/deploy/nginx/<host>.conf` (production:
   `/etc/nginx/sites-available/jsudc.dev`; stage: `/etc/nginx/sites-enabled/stage.jsudc.dev`),
   `nginx -t`, reload. nginx still serves the old `current` at this point;
4. the normal deploy: build, `releases/<new sha>`, `current` swapped, checks.

The old release (`releases/<old sha>`) stays: it is one of the three kept.

The script is in the monorepo only after the merge, so the first run uses a copy of
it, e.g. for production:

```sh
scp website/deploy/prod.sh digitalcube-production-websites:/tmp/prod.sh
ssh digitalcube-production-websites /tmp/prod.sh
```

**Rollback** (production; stage the same with its paths and `sites-enabled`):

```sh
cd /home/digital/sites/jsudc.dev
ln -sfn releases/<old sha> .current.tmp && mv -T .current.tmp current   # the site as it was
# only if the old checkout should deploy again (old prod.sh):
mv -T src src.jsudc-<new sha> && mv -T src.jsudc-website-<old sha> src
sudo ln -sfn /home/digital/sites/jsudc.dev/src/deploy/nginx/jsudc.dev.conf /etc/nginx/sites-available/jsudc.dev
sudo nginx -t && sudo systemctl reload nginx
```

The vhost's server blocks did not change in the move (only its comments), so the
first line alone restores what is served.

## Rehearsal

`--rehearse <dir>` runs the same steps in a scratch directory on any host, as any
user, with no sudo: `ROOT=<dir>`, the vhost rendered into `<dir>/nginx` (production's
paths replaced, `listen 127.0.0.1:<port>`) and served by an nginx of this user on
`127.0.0.1:${REHEARSE_HTTP_PORT:-8098}` (stage: `8097`); the edge is not checked.
A `<dir>/src` that is a clone of `digital-cube/jsudc-website` rehearses the migration
too. `--rehearse <dir> --rehearse-down` stops that nginx.

```sh
website/deploy/prod.sh --rehearse ~/tmp/jsudc.dev --ref origin/<branch>
curl -s -H 'Host: jsudc.dev' http://127.0.0.1:8098/ | head
website/deploy/prod.sh --rehearse ~/tmp/jsudc.dev --rehearse-down
```

## Not carried over: the Pages workflows

The old repository had two workflows that deployed `dist/` to a hosted static
platform, Cloudflare Pages and GitHub Pages. Both ran only when the repository
variable `DEPLOY_TARGET` named them, and it never did: production has been nginx
from the start. A workflow under `website/.github/` would never run in the monorepo,
so they were not carried over. They are in this directory's history
(`git log --all -- website/.github/workflows`) should a hosted platform ever be chosen;
they would then need to build from the root (`npm ci`, `npm run build:website`,
`website/dist`).

## Build variables

`src/site.mjs`: `SITE_URL`, the site's own origin (default `https://jsudc.dev`), and
`EXAMPLE_URL`, where every live-example link points (default
`https://examples.jsudc.dev`; `stage.sh` passes `https://examples.stage.jsudc.dev`).
