# Releasing @jsudc/core, @jsudc/server and @jsudc/react

One version for all three packages, always released together, even when one of them did
not change. The order is fixed: **bump, CHANGELOG, pull request, merge, and only then the
tag `v<version>` on `main`.** A tag made before the merge points at a commit that is not on
`main`: that broke Publish on 0.7.0, 0.8.0 and 0.8.1 in the old repositories, and
`publish.yml` now refuses it. The examples use `0.11.0`.

## 1. Bump, on a branch of `main`

```sh
cd /home/digital/work/jsudc-monorepo
git checkout main && git pull --ff-only origin main && git checkout -b release/v0.11.0
V=0.11.0
npm version "$V" --no-git-tag-version --workspaces-update=false -w @jsudc/core -w @jsudc/server -w @jsudc/react
npm pkg set "peerDependencies.@jsudc/core=^$V" "devDependencies.@jsudc/core=^$V" -w @jsudc/server -w @jsudc/react
npm pkg set "dependencies.@jsudc/core=^$V" -w @jsudc/shared -w @jsudc/backend -w @jsudc/frontend
npm pkg set "dependencies.@jsudc/server=^$V" -w @jsudc/backend
npm pkg set "dependencies.@jsudc/react=^$V" -w @jsudc/frontend
npm install --package-lock-only --ignore-scripts
```

In a thilo ticket the session works in its own checkout, already on a branch: it skips the
`cd` and the branch line. The example's ranges move too: in 0.x, `^0.10.0` does not match 0.11.0, so npm would take
0.10.0 from the registry instead of linking the workspace.

## 2. CHANGELOG, all three

In `packages/{core,server,react}/CHANGELOG.md`, rename `## [Unreleased]` to
`## [0.11.0] - <date>` and open a new empty `## [Unreleased]` above it. A package with no
change says so ("No change; released with core and react."). At the bottom, point
`[Unreleased]` at `compare/v0.11.0...HEAD` and add
`[0.11.0]: https://github.com/digital-cube/jsudc/compare/v0.10.0...v0.11.0`.

## 3. Check, commit, pull request, merge

```sh
cd /home/digital/work/jsudc-monorepo
npm ci && npm run build && npm run lint && npm run typecheck
TEST_DATABASE_URL=postgresql://jsudc:123@localhost/jsudc_server_test npm test -w @jsudc/server
npm test -w @jsudc/core -w @jsudc/react -w @jsudc/backend -w @jsudc/frontend
npm pack --dry-run -w @jsudc/core -w @jsudc/server -w @jsudc/react   # dist, README, LICENSE
git commit -am "release: 0.11.0" && git push -u origin release/v0.11.0
gh pr create --base main --title "release: 0.11.0" --body "Bump and CHANGELOG for 0.11.0."
```

Merge when CI is green (every job, the e2e too). Who merges is the project's PR merge
setting, as for any pull request.

## 4. Tag `main` after the merge

Igor pushes the tag. A thilo ticket session never does; the Planning chat may do it on
his explicit go-ahead, with his `gh` login, which is how `v0.10.0` went out.

```sh
cd /home/digital/work/jsudc-monorepo
git checkout main && git pull --ff-only origin main
grep '"version"' packages/core/package.json packages/server/package.json packages/react/package.json   # 0.11.0 three times, else stop
git tag v0.11.0
env -u GH_CONFIG_DIR -u GH_TOKEN -u GITHUB_TOKEN git \
  -c credential.https://github.com.helper= \
  -c 'credential.https://github.com.helper=!/usr/bin/gh auth git-credential' \
  push origin v0.11.0
```

The `env -u` and `-c` lines make git use your own `gh` login instead of the Thilo app token
of a thilo checkout; elsewhere `git push origin v0.11.0` is enough.

## 5. What Publish does

[`publish.yml`](../.github/workflows/publish.yml) runs on the pushed tag and, before it
builds anything, checks that the tag is `v` + the version of all three `package.json`, that
`@jsudc/core` is `^<version>` in every field of server and react, and that the tagged
commit is on `main`. Then `npm ci`, build, the tests (the server on its own database),
`check:types` of react, and `npm publish --provenance --access public` of **core, then
server, then react**, each skipped when npm already has that version. There is no npm
token: npm trusts the workflow through OIDC (trusted publisher `digital-cube` / `jsudc` /
`publish.yml`, no environment, on each package's npm access page, saved with **Set up
connection**).

## 6. Verify

```sh
cd /home/digital/work/jsudc-monorepo
npm view @jsudc/core version && npm view @jsudc/server version && npm view @jsudc/react version
node scripts/verify-published.mjs 0.11.0
```

The script installs the three packages and every peer they declare from npm into an
empty directory under `TMPDIR`, and imports every subpath of their `exports` (on this
machine `/tmp` has a quota that the tests fill; `TMPDIR=$HOME/.cache/jsudc-verify` helps).

## When Publish fails part-way

Fix the cause (on npm's side, usually the trusted publisher), then **Re-run failed jobs**
on the same run under Actions → Publish. It skips what is already on npm, so core out
and server not means only server and react go out. Never delete or move the tag, and
never bump for a retry. Only when the tagged code itself is wrong, which the tests catch
before anything is published, does the fix become a new version (0.11.1), through this
page from step 1.
