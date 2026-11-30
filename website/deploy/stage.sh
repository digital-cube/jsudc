#!/usr/bin/env bash
# Deploy https://stage.jsudc.dev on this VM, build-and-swap:
#   clone or fetch the monorepo digital-cube/jsudc into $ROOT/src -> check out
#   origin/main -> npm ci at the repository root -> npm run build in website/ with
#   SITE_URL=https://stage.jsudc.dev and EXAMPLE_URL=https://examples.stage.jsudc.dev
#   -> website/dist to releases/<short sha> -> atomically repoint `current` -> keep
#   the last three releases -> the site through nginx and through the edge.
# Idempotent: when releases/<short sha> already holds that commit built for the
# same SITE_URL and EXAMPLE_URL and `current` points at it, nothing is rebuilt or
# moved; the script only checks the site again.
# The vhost (website/deploy/nginx/stage.jsudc.dev.conf) is linked from $ROOT/src, so
# a deploy that changes it reloads nginx; --install links it the first time.
# The first run on a host whose src/ is still a clone of the old repository
# digital-cube/jsudc-website migrates it: a fresh clone of digital-cube/jsudc
# becomes src/, the old checkout is kept as src.jsudc-website-<sha> (the rollback,
# with releases/<its sha>), and the vhost is re-linked into src/website/deploy/nginx/.
# Works from any copy of the script: it deploys what the remote branch has, not
# the checkout it was started from.
# --rehearse <dir> runs the same steps anywhere but stage (see --help).
#
# Usage: website/deploy/stage.sh [--install] [--branch <name>] [--force]
#                                [--rehearse <dir> [--rehearse-down]]
set -euo pipefail

STAGE_ROOT=/home/digital/sites/stage.jsudc.dev
ROOT="$STAGE_ROOT"
REPO_URL=https://github.com/digital-cube/jsudc.git
OLD_REPO=digital-cube/jsudc-website # what src/ was a clone of before the monorepo
APP=website                         # the site inside the repository
HOST=stage.jsudc.dev
SITE_URL="https://$HOST"
EXAMPLE_URL="${EXAMPLE_URL:-https://examples.stage.jsudc.dev}"
NODE_BIN=/home/digital/.nvm/versions/node/v24.19.0/bin
HTTP=http://127.0.0.1 # nginx on this VM
KEEP=3

usage() {
  cat <<USAGE
Usage: website/deploy/stage.sh [--install] [--branch <name>] [--force]
                               [--rehearse <dir> [--rehearse-down]]

Builds $SITE_URL from $REPO_URL (the monorepo; the site is $APP/) into
$STAGE_ROOT:
  src/                   the checkout (detached at origin/<branch>)
  releases/<short sha>/  one built $APP/dist per commit, the last $KEEP kept
  current -> releases/…  what nginx serves, swapped atomically
npm ci runs at the repository root (one workspace), the build in $APP/. Then it
checks / through nginx on 127.0.0.1 and through the edge.

The first run on a src/ that is still a clone of $OLD_REPO migrates it:
src/ -> src.jsudc-website-<sha> (kept, the rollback), a fresh clone of
$REPO_URL in src/, the vhost re-linked into src/$APP/deploy/nginx/.

  --install        link the vhost into /etc/nginx/sites-enabled/$HOST, nginx -t,
                   reload, then deploy (once per VM; harmless to repeat)
  --branch <name>  branch to build (default: main)
  --force          rebuild even when the release for this commit is already current
  --rehearse <dir> a rehearsal, never stage: ROOT=<dir> (absolute, not
                   $STAGE_ROOT), the vhost rendered into <dir>/nginx and served
                   by an nginx of this user on 127.0.0.1:\${REHEARSE_HTTP_PORT:-8097};
                   no sudo, no edge check
  --rehearse-down  with --rehearse: stop that rehearsal's nginx (the directory is left)
  -h, --help       this text

EXAMPLE_URL (default https://examples.stage.jsudc.dev, the stage example) is where
the site's live-example links point.

Exit codes: 0 deployed, 1 a step failed, 2 usage, 5 nginx on this VM does not
serve the site, 6 this VM serves it but https://$HOST does not (the edge).
USAGE
}

INSTALL=0
BRANCH=main
FORCE=0
REHEARSE=""
REHEARSE_DOWN=0
while (($#)); do
  case "$1" in
    --install) INSTALL=1 ;;
    --branch)
      [[ $# -ge 2 && -n "$2" ]] || { echo "stage.sh: --branch needs a name" >&2; exit 2; }
      BRANCH="$2"
      shift
      ;;
    --force) FORCE=1 ;;
    --rehearse)
      [[ $# -ge 2 && "$2" == /* ]] || { echo "stage.sh: --rehearse needs an absolute directory" >&2; exit 2; }
      REHEARSE="${2%/}"
      shift
      ;;
    --rehearse-down) REHEARSE_DOWN=1 ;;
    -h | --help) usage; exit 0 ;;
    *) echo "stage.sh: unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done
((!REHEARSE_DOWN)) || [[ -n "$REHEARSE" ]] || { echo "stage.sh: --rehearse-down needs --rehearse <dir>" >&2; exit 2; }

if [[ -n "$REHEARSE" ]]; then
  [[ "$REHEARSE" != "$STAGE_ROOT" && "$REHEARSE" != "$STAGE_ROOT"/* ]] ||
    { echo "stage.sh: --rehearse must not be under $STAGE_ROOT" >&2; exit 2; }
  ROOT="$REHEARSE"
  HTTP="http://127.0.0.1:${REHEARSE_HTTP_PORT:-8097}"
fi

SRC="$ROOT/src"
RELEASES="$ROOT/releases"
CURRENT="$ROOT/current"
VHOST_REL="$APP/deploy/nginx/$HOST.conf"
VHOST_SRC="$SRC/$VHOST_REL"
VHOST_ENABLED="/etc/nginx/sites-enabled/$HOST"
NGINX_DIR="$ROOT/nginx" # --rehearse only: the rendered vhost and its nginx

die() { # die <exit code> <message...>
  local code="$1"
  shift
  echo "stage.sh: $*" >&2
  exit "$code"
}
step() { printf '==> %s\n' "$*"; }

# Everything below is in functions, read whole before they run: when this script
# is $SRC/$APP/deploy/stage.sh, the checkout step rewrites it under a running bash.
main() {
  if ((REHEARSE_DOWN)); then
    rehearse_down
    return
  fi
  [[ -z "$REHEARSE" ]] || echo "stage.sh: REHEARSAL in $ROOT — nginx on $HTTP (Host: $HOST)"

  export PATH="$NODE_BIN:$PATH"
  [[ -x "$NODE_BIN/node" ]] || die 1 "no node at $NODE_BIN (nvm install 24.19.0)"

  mkdir -p "$ROOT" "$RELEASES"
  exec 9>"$ROOT/.deploy.lock"
  flock -n 9 || die 1 "another deploy of $HOST is running"

  migrate_old_src

  step "source ($SRC)"
  if [[ ! -d "$SRC/.git" ]]; then
    timeout 300 git clone --quiet "$REPO_URL" "$SRC"
  fi
  timeout 120 git -C "$SRC" fetch --quiet --prune origin
  local target
  target="$(git -C "$SRC" rev-parse --verify --quiet "origin/$BRANCH^{commit}")" ||
    die 1 "origin has no branch $BRANCH"
  # sites-enabled links into this checkout: a commit without the vhost would leave
  # nginx a dangling include, and the next reload of any site on the VM would fail.
  git -C "$SRC" cat-file -e "$target:$VHOST_REL" 2>/dev/null ||
    die 1 "origin/$BRANCH has no $VHOST_REL, refusing to check it out"

  local vhost_before="" vhost_after=""
  [[ -f "$VHOST_SRC" ]] && vhost_before="$(sha256sum <"$VHOST_SRC")"
  git -C "$SRC" checkout --quiet --force --detach "$target"
  git -C "$SRC" clean --quiet -ffdx -e node_modules
  [[ -f "$VHOST_SRC" ]] && vhost_after="$(sha256sum <"$VHOST_SRC")"

  local sha="${target:0:7}"
  echo "    $BRANCH at $sha: $(git -C "$SRC" log -1 --format=%s)"

  step "nginx vhost"
  if [[ -n "$REHEARSE" ]]; then
    rehearse_nginx
  elif ((INSTALL)); then
    [[ -f "$VHOST_SRC" ]] || die 1 "$sha has no $VHOST_SRC"
    sudo ln -sfn "$VHOST_SRC" "$VHOST_ENABLED"
    sudo nginx -t
    sudo systemctl reload nginx
    echo "    $VHOST_ENABLED -> $VHOST_SRC, nginx reloaded"
  elif [[ "$(readlink "$VHOST_ENABLED" 2>/dev/null)" != "$VHOST_SRC" ]]; then
    die 1 "$VHOST_ENABLED is not linked to $VHOST_SRC; run $APP/deploy/stage.sh --install"
  elif [[ "$vhost_before" != "$vhost_after" ]]; then
    sudo nginx -t
    sudo systemctl reload nginx
    echo "    the vhost changed, nginx reloaded"
  else
    echo "    unchanged"
  fi

  # What a release was built from; a release is reused only when all of it matches.
  local stamp release="$RELEASES/$sha"
  stamp="$(printf 'commit=%s\nsite_url=%s\nexample_url=%s\n' "$target" "$SITE_URL" "$EXAMPLE_URL")"

  if ((!FORCE)) && [[ -f "$release/.release" && "$(cat "$release/.release")" == "$stamp" ]]; then
    step "build: releases/$sha already has $sha for $SITE_URL, not rebuilding"
  else
    # The whole workspace is installed (one lock); the site needs no Cypress binary.
    # npm ci also runs the root `prepare`, which builds packages/*/dist: the site's
    # Reference is generated from that packages/core, so the build must come after it.
    step "npm ci (repository root, builds packages/*/dist)"
    (cd "$SRC" && CYPRESS_INSTALL_BINARY=0 timeout 900 npm ci --no-audit --no-fund --loglevel=error)
    step "npm run build in $APP/ (SITE_URL=$SITE_URL EXAMPLE_URL=$EXAMPLE_URL)"
    (cd "$SRC/$APP" && SITE_URL="$SITE_URL" EXAMPLE_URL="$EXAMPLE_URL" timeout 900 npm run build)
    [[ -f "$SRC/$APP/dist/index.html" ]] || die 1 "the build left no $APP/dist/index.html"

    local next="$release.new"
    rm -rf "$next"
    cp -a "$SRC/$APP/dist" "$next"
    printf '%s\n' "$stamp" >"$next/.release"
    if [[ -e "$release" ]]; then
      # A rebuild of the same commit: serve .new while the old copy is replaced.
      swap "$sha.new"
      rm -rf "$release"
      cp -a "$next" "$release"
      swap "$sha"
      rm -rf "$next"
    else
      mv "$next" "$release"
    fi
  fi

  if [[ "$(readlink "$CURRENT" 2>/dev/null)" == "releases/$sha" ]]; then
    step "current: already releases/$sha"
  else
    touch "$release"
    swap "$sha"
    step "current -> releases/$sha"
  fi

  step "prune (keep $KEEP)"
  local old
  # newest first by the time each release became current; never the current one
  find "$RELEASES" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %p\n' | sort -rn | cut -d' ' -f2- |
    tail -n +$((KEEP + 1)) | while read -r old; do
    [[ "$old" == "$RELEASES/$sha" ]] && continue
    echo "    removing releases/${old##*/}"
    rm -rf "$old"
  done

  check
  if [[ -n "$REHEARSE" ]]; then
    echo "stage.sh: REHEARSAL in $ROOT serves $BRANCH at $sha on $HTTP (Host: $HOST)"
  else
    echo "stage.sh: $SITE_URL serves $BRANCH at $sha"
  fi
}

# The first run after the move to the monorepo: src/ is still a clone of
# $OLD_REPO. Clone the monorepo beside it, then swap the directories and re-link
# the vhost at once (its link pointed into the old src/deploy/nginx/ and would
# dangle). The old checkout stays as src.jsudc-website-<sha>, and the release it
# built stays in releases/ (the newest $KEEP are kept): a rollback is two links.
migrate_old_src() {
  [[ -d "$SRC/.git" ]] || return 0
  local origin
  origin="$(git -C "$SRC" remote get-url origin 2>/dev/null || true)"
  case "$origin" in
    "$REPO_URL" | "${REPO_URL%.git}") return 0 ;;
    *"/$OLD_REPO" | *"/$OLD_REPO.git" | *":$OLD_REPO" | *":$OLD_REPO.git") ;;
    *) die 1 "$SRC is a clone of '$origin', neither $REPO_URL nor $OLD_REPO — move it away by hand" ;;
  esac
  local old_sha aside new="$ROOT/src.new"
  old_sha="$(git -C "$SRC" rev-parse --short=7 HEAD)"
  aside="$ROOT/src.jsudc-website-$old_sha"
  step "migrate: $SRC is a clone of $OLD_REPO at $old_sha — moving to $REPO_URL"
  [[ ! -e "$aside" ]] || die 1 "$aside exists already; look at it, then remove or rename it"

  # Everything that can fail runs before the old checkout is touched.
  rm -rf "$new"
  timeout 300 git clone --quiet "$REPO_URL" "$new"
  local target
  target="$(git -C "$new" rev-parse --verify --quiet "origin/$BRANCH^{commit}")" ||
    die 1 "the fresh clone has no origin/$BRANCH; $SRC was not touched ($new is left to look at)"
  git -C "$new" cat-file -e "$target:$VHOST_REL" 2>/dev/null ||
    die 1 "origin/$BRANCH has no $VHOST_REL; $SRC was not touched ($new is left to look at)"
  git -C "$new" checkout --quiet --detach "$target"

  mv -T "$SRC" "$aside"
  mv -T "$new" "$SRC"
  echo "    src/ -> ${aside##*/} (kept: the rollback), the fresh clone -> src/"

  if [[ -z "$REHEARSE" && -L "$VHOST_ENABLED" ]]; then
    # The old link points into the moved checkout: re-link it now, not after the build.
    sudo ln -sfn "$VHOST_SRC" "$VHOST_ENABLED"
    sudo nginx -t ||
      die 1 "nginx -t failed after re-linking $VHOST_ENABLED -> $VHOST_SRC; roll back as in website/DEPLOY.md"
    sudo systemctl reload nginx
    echo "    $VHOST_ENABLED -> $VHOST_SRC, nginx reloaded (it still serves current -> releases/$old_sha)"
  fi
}

# --rehearse: the vhost of the checkout with stage's paths, port and logs
# replaced, served by an nginx of this user (started, or reloaded when running).
rehearse_nginx() {
  local nginx_bin port="${HTTP##*:}"
  nginx_bin="$(command -v nginx || echo /usr/sbin/nginx)"
  mkdir -p "$NGINX_DIR/tmp"
  sed -e "s#$STAGE_ROOT#$ROOT#g" \
    -e "s#^\( *\)listen 80;#\1listen 127.0.0.1:$port;#" -e '/listen \[::\]:80;/d' \
    -e "s#/var/log/nginx/#$NGINX_DIR/#g" "$VHOST_SRC" >"$NGINX_DIR/$HOST.conf"
  cat >"$NGINX_DIR/nginx.conf" <<NGINX
# REHEARSAL nginx for $ROOT, written by stage.sh --rehearse
pid $NGINX_DIR/nginx.pid;
error_log $NGINX_DIR/error.log;
events {}
http {
    include /etc/nginx/mime.types;
    default_type application/octet-stream;
    client_body_temp_path $NGINX_DIR/tmp/body;
    proxy_temp_path $NGINX_DIR/tmp/proxy;
    fastcgi_temp_path $NGINX_DIR/tmp/fastcgi;
    uwsgi_temp_path $NGINX_DIR/tmp/uwsgi;
    scgi_temp_path $NGINX_DIR/tmp/scgi;
    access_log $NGINX_DIR/access.log;
    include $NGINX_DIR/$HOST.conf;
}
NGINX
  local -a ngx=("$nginx_bin" -p "$NGINX_DIR" -c "$NGINX_DIR/nginx.conf" -e "$NGINX_DIR/error.log")
  "${ngx[@]}" -t -q || die 1 "the rendered vhost $NGINX_DIR/$HOST.conf does not pass nginx -t"
  if [[ -f "$NGINX_DIR/nginx.pid" ]] && kill -0 "$(cat "$NGINX_DIR/nginx.pid")" 2>/dev/null; then
    "${ngx[@]}" -s reload
    echo "    $NGINX_DIR/$HOST.conf rendered from $VHOST_SRC, nginx -t ok, reloaded (pid $(cat "$NGINX_DIR/nginx.pid"))"
  else
    # Without fd 9: the daemon would inherit the deploy lock and hold it for good.
    "${ngx[@]}" 9>&-
    echo "    $NGINX_DIR/$HOST.conf rendered from $VHOST_SRC, nginx -t ok, started on $HTTP"
  fi
}

rehearse_down() {
  step "rehearsal down: the nginx in $NGINX_DIR"
  if [[ -f "$NGINX_DIR/nginx.pid" ]] && kill -0 "$(cat "$NGINX_DIR/nginx.pid")" 2>/dev/null; then
    "$(command -v nginx || echo /usr/sbin/nginx)" -p "$NGINX_DIR" -c "$NGINX_DIR/nginx.conf" -e "$NGINX_DIR/error.log" -s stop
    echo "    stopped"
  else
    echo "    not running"
  fi
  echo "    done ($ROOT itself is left)"
}

# Point `current` at releases/<name> with one rename(2): no moment without it.
swap() {
  ln -sfn "releases/$1" "$ROOT/.current.tmp"
  mv -T "$ROOT/.current.tmp" "$CURRENT"
}

check() {
  step "$HTTP/ (Host: $HOST, up to 30 s)"
  # For a moment after a reload nginx's old workers still answer with the old vhost.
  local deadline=$((SECONDS + 30)) page
  until page="$(curl -fsS -m 15 -H "Host: $HOST" "$HTTP/" 2>/dev/null)" &&
    grep -q "<link rel=\"canonical\" href=\"$SITE_URL/\"" <<<"$page"; do
    ((SECONDS < deadline)) ||
      die 5 "nginx on this VM does not serve the built site for $HOST: $(head -c 300 <<<"${page:-}") — tail /var/log/nginx/stage.jsudc.error.log"
    sleep 2
  done
  echo "    200, canonical $SITE_URL/"

  if [[ -n "$REHEARSE" ]]; then
    step "$SITE_URL/ through the edge — skipped in a rehearsal"
    return
  fi
  step "$SITE_URL/"
  local code
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 30 "$SITE_URL/" || true)"
  [[ "$code" == 200 ]] ||
    die 6 "this VM serves the site but $SITE_URL/ answers $code: the edge in front of this VM does not route $HOST here"
  echo "    200"
}

main
exit
