#!/usr/bin/env bash
# Deploy examples.stage.jsudc.dev (stage) end to end from the monorepo checkout
# /home/digital/work/jsudc-monorepo on main (digital-cube/jsudc; the app is examples/app):
#   merge --ff-only <branch> (default origin/main, fetched) -> stop jsudc-dev -> npm ci
#   -> build (the workspace packages core -> server, react, then the example)
#   -> migrate -> seed -> start jsudc-dev -> /healthz through nginx -> every collection answers.
# The unit is stopped BEFORE npm ci: Vite serves "Failed to resolve import"
# while node_modules is replaced under a running dev server.
# The script runs from a temporary copy of itself, and when the merge changed
# examples/app/deploy/deploy.sh it re-executes the merged version with --no-merge, so
# a deploy always runs the script it has just merged.
# @jsudc/core, server and react are the workspace packages of this checkout, built
# by `npm run build` before the example; nothing of them comes from npmjs.org.
#
# Usage: examples/app/deploy/deploy.sh [--branch origin/main] [--reset-seed] [--no-merge]
set -euo pipefail

# Run from a copy, never from the checkout: the merge below rewrites this file,
# and bash reads a script in chunks, so it would carry on at the same byte offset of
# the new file. The copy records where the checkout is; it deletes itself on exit.
if [[ -z "${DEPLOY_SH_COPY:-}" ]]; then
  repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd -P)" # examples/app/deploy -> the root"
  copy="$(mktemp "${TMPDIR:-/tmp}/deploy.sh.XXXXXX")"
  cp "${BASH_SOURCE[0]}" "$copy"
  DEPLOY_SH_COPY="$copy" DEPLOY_SH_REPO="$repo" exec bash "$copy" "$@"
fi
COPY="$DEPLOY_SH_COPY"
REPO="$DEPLOY_SH_REPO"
unset DEPLOY_SH_COPY DEPLOY_SH_REPO
trap 'rm -f "$COPY"' EXIT

EXPECTED_ROOT=/home/digital/work/jsudc-monorepo
APP=examples/app # the example app inside the repository
SELF="$APP/deploy/deploy.sh"
SITE=examples.stage.jsudc.dev
UNIT=jsudc-dev
NODE_BIN=/home/digital/.nvm/versions/node/v24.19.0/bin

usage() {
  cat <<EOF
Usage: $SELF [--branch origin/main] [--reset-seed] [--no-merge]

Deploys $SITE from the monorepo checkout $EXPECTED_ROOT (must be on main, clean;
the app is $APP):
  git fetch origin, git merge --ff-only <branch>, systemctl --user stop $UNIT,
  npm ci and npm run build at the repository root (the workspace packages
  @jsudc/core -> server, react, then the example), npm run db:migrate -w @jsudc/backend,
  npm run seed, systemctl --user start $UNIT, then waits for /healthz through nginx
  and lists one row of every postgres collection.
  It runs from a temporary copy of itself; when the merge changed $SELF it
  re-executes the merged one with --no-merge (--reset-seed is passed on).

  --branch <ref>   what to fast-forward main to: origin/main (default; the pull
                   requests are merged on GitHub) or a local branch
  --no-merge       skip the merge, redeploy what main has now
  --reset-seed     seed with --reset: every database collection goes back to its
                   schema.json (v1) and seed.json — edits made on the site are LOST
  -h, --help       this text

Exit codes: 0 deployed, 1 a step failed, 2 usage, 3 refused (wrong checkout,
not on main, dirty tree), 4 merge is not a fast-forward, 5 the site did not come up.
Use $APP/deploy/install.sh (not this) when only the unit or the vhost changed and nothing else,
and once before the first deploy from this checkout (it links the unit and the vhost here).
EOF
}

BRANCH=origin/main
RESET_SEED=0
MERGE=1
KEEP_ARGS=() # what a re-exec after the merge passes on (--branch is done by then)
while (($#)); do
  case "$1" in
    --branch)
      [[ $# -ge 2 && -n "$2" ]] || { echo "deploy.sh: --branch needs a name" >&2; exit 2; }
      BRANCH="$2"
      shift
      ;;
    --reset-seed) RESET_SEED=1; KEEP_ARGS+=("$1") ;;
    --no-merge) MERGE=0 ;;
    -h | --help) usage; exit 0 ;;
    *) echo "deploy.sh: unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

die() { # die <exit code> <message...>
  local code="$1"
  shift
  echo "deploy.sh: $*" >&2
  exit "$code"
}
step() { printf '\n==> %s\n' "$*"; }

[[ "$REPO" == "$EXPECTED_ROOT" ]] ||
  die 3 "refusing to deploy from $REPO — the live site runs from $EXPECTED_ROOT"
cd "$REPO"
export PATH="$NODE_BIN:$PATH"
command -v jq >/dev/null || die 3 "jq is required (sudo apt install jq)"

current="$(git symbolic-ref --short -q HEAD || true)"
[[ "$current" == "main" ]] || die 3 "not on main (on '${current:-detached HEAD}'): git switch main"
[[ -z "$(git status --porcelain)" ]] ||
  die 3 "the working tree is dirty — commit or clean it first:
$(git status --short)"

# A re-exec after the merge (below) hands over where main was before it, so the
# $APP/deploy/nginx check further down still sees what that merge brought.
BEFORE="${DEPLOY_SH_BEFORE:-$(git rev-parse HEAD)}"
unset DEPLOY_SH_BEFORE
if ((MERGE)); then
  step "git merge --ff-only $BRANCH"
  timeout 120 git fetch --quiet --prune origin
  git rev-parse --verify -q "$BRANCH^{commit}" >/dev/null || die 3 "no such branch or ref '$BRANCH'"
  timeout 60 git merge --ff-only "$BRANCH" ||
    die 4 "main cannot fast-forward to $BRANCH — rebase $BRANCH on main first; nothing was changed"
  if ! git diff --quiet "$BEFORE" HEAD -- "$SELF"; then
    echo "the merge brought a new $SELF — re-executing it with --no-merge"
    rm -f "$COPY"
    DEPLOY_SH_BEFORE="$BEFORE" exec "$REPO/$SELF" --no-merge "${KEEP_ARGS[@]}"
  fi
else
  step "skipping the merge (--no-merge)"
fi

# From here on the service may be down: say so when a step fails.
STOPPED=0
on_err() {
  local code=$?
  if ((STOPPED)); then
    echo >&2
    echo "deploy.sh: FAILED (exit $code) with $UNIT stopped — the site is down." >&2
    echo "  fix the step above, then: $SELF --no-merge" >&2
    echo "  or bring the old state back up: systemctl --user start $UNIT" >&2
  else
    echo "deploy.sh: FAILED (exit $code)" >&2
  fi
}
trap on_err ERR

step "systemctl --user stop $UNIT"
STOPPED=1
timeout 60 systemctl --user stop "$UNIT"

step "npm ci (repository root)"
timeout 900 npm ci --no-audit --no-fund

# The workspace packages first (core, then server and react), then the example: the
# dev stack resolves @jsudc/* to packages/*/dist.
step "npm run build (packages, then the example)"
timeout 900 npm run build
for built in packages/core/dist/index.js packages/server/dist/index.js packages/react/dist/index.js; do
  [[ -f "$built" ]] || die 1 "the build left no $built"
done

step "npm run db:migrate -w @jsudc/backend"
timeout 120 npm run db:migrate -w @jsudc/backend

if ((RESET_SEED)); then
  step "npm run seed -- --reset"
  echo "WARNING: --reset-seed — every database collection is reseeded; edits made on the site (companies, …) are lost." >&2
  timeout 300 npm run seed -- --reset
else
  step "npm run seed (new collections only)"
  timeout 300 npm run seed
fi

# The unit and the vhost are symlinks into this checkout: pick up a change the merge brought.
step "systemctl --user start $UNIT"
timeout 30 systemctl --user daemon-reload
if ! git diff --quiet "$BEFORE" HEAD -- "$APP/deploy/nginx"; then
  echo "$APP/deploy/nginx changed in this merge: nginx -t && reload"
  timeout 30 sudo nginx -t
  timeout 30 sudo systemctl reload nginx
fi
timeout 60 systemctl --user start "$UNIT"
STOPPED=0
trap - ERR

udc() { # udc <action> <json body> — POST through nginx, prints the answer
  curl -sS -m 15 -X POST "http://127.0.0.1/udc/$1" \
    -H "Host: $SITE" -H 'content-type: application/json' -d "$2"
}

step "waiting for /healthz through nginx (up to 120 s)"
deadline=$((SECONDS + 120))
until curl -fsS -m 5 -o /dev/null -H "Host: $SITE" http://127.0.0.1/healthz 2>/dev/null; do
  ((SECONDS < deadline)) ||
    die 5 "/healthz did not answer within 120 s — journalctl --user -u $UNIT -n 100"
  sleep 2
done
echo "healthz ok after $((120 - (deadline - SECONDS))) s"

step "POST /udc/collections"
answer="$(udc collections '{}')" || die 5 "POST /udc/collections failed"
[[ "$(jq -r '.kind' <<<"$answer")" == "udc.collections.ok" ]] ||
  die 5 "POST /udc/collections answered: $(head -c 500 <<<"$answer")"
jq -r '.payload.collections[] | "  \(.name)  (\(.source_kind))"' <<<"$answer"

step "POST /udc/list limit 1 on every postgres_jsonb collection"
failed=0
while read -r name; do
  body="$(jq -nc --arg c "$name" '{collection: $c, page: {limit: 1}}')"
  reply="$(udc list "$body" || echo '{"kind":"curl failed"}')"
  kind="$(jq -r '.kind // "no kind"' <<<"$reply" 2>/dev/null || echo "not json")"
  if [[ "$kind" == "udc.list.ok" ]]; then
    echo "  ok    $name"
  else
    echo "  FAIL  $name: $(head -c 300 <<<"$reply")" >&2
    failed=$((failed + 1))
  fi
done < <(jq -r '.payload.collections[] | select(.source_kind == "postgres_jsonb") | .name' <<<"$answer")
((failed == 0)) || die 5 "$failed collection(s) answered an error to list"

echo
git log -1 --format='HEAD %h %s (%ci)'
echo "deployed -> https://$SITE  (TLS at the edge; this VM answers on :80)"
