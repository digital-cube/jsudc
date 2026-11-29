#!/usr/bin/env bash
# Deploy https://examples.jsudc.dev on digitalcube-production-websites, build-and-swap:
#   clone or fetch the monorepo digital-cube/jsudc into $ROOT/src -> check out origin/main
#   -> npm ci + npm run build at the repository root (the workspace packages
#   @jsudc/core -> server, react first, then the example) -> db:migrate -> seed
#   (new collections only) -> examples/app/frontend/dist to releases/<short sha>
#   -> atomically repoint `current` -> restart the jsudc-prod user unit -> /healthz
#   through nginx -> every postgres collection answers -> keep the last three releases.
# The example app lives in $ROOT/src/examples/app: its backend/.env (the generated
# database password) and backend/data (the SQLite tasks example) are there.
# Idempotent: when releases/<short sha> already holds that commit and `current`
# points at it and the unit is up, nothing is checked out, rebuilt, migrated or
# restarted; the script only checks the site again.
# The unit (examples/app/deploy/systemd/jsudc-prod.service) and the vhost
# (examples/app/deploy/nginx/examples.jsudc.dev.conf) are symlinks into $ROOT/src, so
# a deploy that changes the vhost reloads nginx; --install links them the first time
# and creates the Postgres role and database.
# The first run on a host whose src/ is still a clone of the old repository
# digital-cube/jsudc-example migrates it: a fresh clone of digital-cube/jsudc becomes
# src/, the old checkout is kept as src.jsudc-example-<sha> (the rollback), its
# backend/.env is copied and its backend/data moved to examples/app/backend/, and the
# unit and the vhost are re-linked into the new checkout.
# Works from any copy of the script (scp it to /tmp for the first run): it deploys
# what origin/main has, not the checkout it was started from. After the first run
# it lives in $ROOT/src/examples/app/deploy/prod.sh.
# --rehearse <dir> runs the same steps anywhere but production (see --help).
#
# Usage: examples/app/deploy/prod.sh [--install] [--ref <committish>] [--reset-seed] [--force]
#                                    [--rehearse <dir> [--rehearse-down]]
set -euo pipefail

PROD_ROOT=/home/digital/sites/examples.jsudc.dev
ROOT="$PROD_ROOT"
REPO_URL=https://github.com/digital-cube/jsudc.git
OLD_REPO=digital-cube/jsudc-example # what src/ was a clone of before the monorepo
APP=examples/app                     # the example app inside the repository
SITE=examples.jsudc.dev
EXPECTED_HOST=digitalcube-production-websites
EXPECTED_USER=digital
UNIT=jsudc-prod
PORT=5100
DB_NAME=jsudc
DB_USER=jsudc
HTTP=http://127.0.0.1 # nginx on this VM
KEEP=3

usage() {
  cat <<USAGE
Usage: examples/app/deploy/prod.sh [--install] [--ref <committish>] [--reset-seed] [--force]
                                   [--rehearse <dir> [--rehearse-down]]

Runs ON $EXPECTED_HOST as $EXPECTED_USER. Builds https://$SITE from
$REPO_URL (the monorepo; the app is $APP) into $PROD_ROOT:
  src/                         the checkout (detached at origin/main)
  src/$APP/backend/.env   the database password (mode 600)
  src/$APP/backend/data/  the SQLite file of the tasks example (tasks.db)
  releases/<short sha>/        one built $APP/frontend/dist per commit, the last $KEEP kept
  current -> releases/…        what nginx serves, swapped atomically
  node -> ~/.nvm/…/bin         the Node the unit runs (newest installed v24)
npm ci and npm run build run at the repository root: the workspace packages
(@jsudc/core, then server and react) are built before the example. Then it
restarts the user unit $UNIT (Fastify on 127.0.0.1:$PORT), waits for /healthz
through nginx, POSTs /udc/collections and lists one row of every postgres_jsonb
collection, and checks https://$SITE/healthz through the edge.

The first run on a src/ that is still a clone of $OLD_REPO migrates it:
src/ -> src.jsudc-example-<sha> (kept, the rollback), a fresh clone of
$REPO_URL in src/, backend/.env copied and backend/data moved to
src/$APP/backend/, the unit and the vhost re-linked into src/$APP/deploy/.

  --install        the one-time steps, harmless to repeat: Postgres role and
                   database $DB_NAME with a generated password written to
                   src/$APP/backend/.env (mode 600), loginctl enable-linger, link
                   the unit and the vhost (the hand-written "coming soon" vhost is
                   kept as /etc/nginx/sites-available/$SITE.coming-soon), nginx -t, reload
  --ref <c>        deploy this committish instead of origin/main (a tag, a sha,
                   origin/<branch>); for a rollback or a pinned build
  --reset-seed     seed with --reset: every database collection goes back to its
                   schema.json (v1) and seed.json — edits made on the site are LOST
  --force          rebuild even when the release for this commit is already current
  --rehearse <dir> a rehearsal, never production: ROOT=<dir> (absolute, not
                   $PROD_ROOT) on any host, unit jsudc-rehearse on
                   127.0.0.1:\${REHEARSE_PORT:-5199} (rendered from the unit, not linked),
                   database jsudc_rehearse, and the vhost rendered into <dir>/nginx and
                   served by an nginx of this user on 127.0.0.1:\${REHEARSE_HTTP_PORT:-8099};
                   no sudo except psql as postgres, no linger, no edge check
  --rehearse-down  with --rehearse: stop and remove that rehearsal's unit and nginx
                   and drop its database and role (the directory is left)
  -h, --help       this text

Exit codes: 0 deployed, 1 a step failed, 2 usage, 3 refused (root, another
host or user, missing tool, no backend/.env without --install), 5 the site
does not answer through nginx on this VM, 6 this VM answers but
https://$SITE does not (the edge).
USAGE
}

INSTALL=0
REF=origin/main
RESET_SEED=0
FORCE=0
REHEARSE=""
REHEARSE_DOWN=0
while (($#)); do
  case "$1" in
    --install) INSTALL=1 ;;
    --ref)
      [[ $# -ge 2 && -n "$2" ]] || { echo "prod.sh: --ref needs a committish" >&2; exit 2; }
      REF="$2"
      shift
      ;;
    --reset-seed) RESET_SEED=1 ;;
    --force) FORCE=1 ;;
    --rehearse)
      [[ $# -ge 2 && "$2" == /* ]] || { echo "prod.sh: --rehearse needs an absolute directory" >&2; exit 2; }
      REHEARSE="${2%/}"
      shift
      ;;
    --rehearse-down) REHEARSE_DOWN=1 ;;
    -h | --help) usage; exit 0 ;;
    *) echo "prod.sh: unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done
((!REHEARSE_DOWN)) || [[ -n "$REHEARSE" ]] || { echo "prod.sh: --rehearse-down needs --rehearse <dir>" >&2; exit 2; }

if [[ -n "$REHEARSE" ]]; then
  [[ "$REHEARSE" != "$PROD_ROOT" && "$REHEARSE" != "$PROD_ROOT"/* ]] ||
    { echo "prod.sh: --rehearse must not be under $PROD_ROOT" >&2; exit 2; }
  ROOT="$REHEARSE"
  UNIT=jsudc-rehearse
  PORT="${REHEARSE_PORT:-5199}"
  DB_NAME=jsudc_rehearse
  DB_USER=jsudc_rehearse
  HTTP="http://127.0.0.1:${REHEARSE_HTTP_PORT:-8099}"
fi

SRC="$ROOT/src"
APP_DIR="$SRC/$APP"
RELEASES="$ROOT/releases"
CURRENT="$ROOT/current"
NODE_LINK="$ROOT/node" # -> the nvm bin dir; the unit's PATH and ExecStart go through it
ENV_FILE="$APP_DIR/backend/.env"
DATA_DIR="$APP_DIR/backend/data"
VHOST_SRC="$APP_DIR/deploy/nginx/$SITE.conf"
VHOST_AVAILABLE="/etc/nginx/sites-available/$SITE"
VHOST_ENABLED="/etc/nginx/sites-enabled/$SITE"
UNIT_SRC="$APP_DIR/deploy/systemd/jsudc-prod.service"
UNIT_DST="$HOME/.config/systemd/user/$UNIT.service"
NGINX_DIR="$ROOT/nginx" # --rehearse only: the rendered vhost and its nginx

die() { # die <exit code> <message...>
  local code="$1"
  shift
  echo "prod.sh: $*" >&2
  exit "$code"
}
step() { printf '\n==> %s\n' "$*"; }
sql() { sudo -n -u postgres psql -v ON_ERROR_STOP=1 -X -Atq "$@"; }

# Everything below is in functions, read whole before they run: when this script
# is $APP_DIR/deploy/prod.sh, the checkout step rewrites it under a running bash.
main() {
  [[ $EUID -ne 0 ]] || die 3 "refusing to run as root — run it as $EXPECTED_USER"
  if [[ -z "$REHEARSE" ]]; then
    [[ "$(hostname)" == "$EXPECTED_HOST" ]] ||
      die 3 "refusing to run on $(hostname) — this script deploys production on $EXPECTED_HOST (a rehearsal: --rehearse <dir>)"
    [[ "$(id -un)" == "$EXPECTED_USER" ]] || die 3 "refusing to run as $(id -un) — the site belongs to $EXPECTED_USER"
  fi
  local tool
  for tool in git jq curl flock openssl sudo nginx; do
    command -v "$tool" >/dev/null || [[ -x "/usr/sbin/$tool" ]] || die 3 "$tool is required (sudo apt install $tool)"
  done
  sudo -n true 2>/dev/null || die 3 "passwordless sudo is required (nginx, loginctl, psql as postgres)"
  # systemctl --user needs the user manager's runtime dir, also under a bare `ssh host cmd`.
  export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
  # NODE_ENV=production would make npm ci skip the devDependencies the build (vite,
  # tsc) and the start script (tsx) need; the unit sets it for the backend itself.
  unset NODE_ENV

  if ((REHEARSE_DOWN)); then
    rehearse_down
    return
  fi
  [[ -z "$REHEARSE" ]] || echo "prod.sh: REHEARSAL in $ROOT — unit $UNIT on :$PORT, nginx on $HTTP, database $DB_NAME"

  mkdir -p "$ROOT" "$RELEASES"
  exec 9>"$ROOT/.deploy.lock"
  flock -n 9 || die 1 "another deploy of $SITE is running"

  step "node"
  pick_node
  export PATH="$NODE_LINK:$PATH"
  echo "    $NODE_LINK -> $(readlink "$NODE_LINK") ($(node --version), npm $(npm --version))"

  migrate_old_src

  step "source ($SRC)"
  if [[ ! -d "$SRC/.git" ]]; then
    timeout 300 git clone --quiet "$REPO_URL" "$SRC"
  fi
  timeout 120 git -C "$SRC" fetch --quiet --prune origin
  local target
  target="$(git -C "$SRC" rev-parse --verify --quiet "$REF^{commit}")" ||
    die 1 "no such commit: $REF (origin was fetched)"
  # sites-enabled and the unit link into this checkout: a commit without those files
  # would leave nginx a dangling include, and the next reload of any site would fail.
  local f
  for f in "$APP/deploy/nginx/$SITE.conf" "$APP/deploy/systemd/jsudc-prod.service"; do
    git -C "$SRC" cat-file -e "$target:$f" 2>/dev/null ||
      die 1 "$REF has no $f, refusing to check it out"
  done
  local sha="${target:0:7}" stamp="commit=$target"
  local release="$RELEASES/$sha" fresh=1

  # A release is reused only when it was built from this very commit, and then the
  # checkout is left alone too: git clean -x would delete the built packages/*/dist
  # that the running backend resolves @jsudc/server and @jsudc/core to.
  if ((!FORCE)) && [[ "$(git -C "$SRC" rev-parse HEAD)" == "$target" ]] &&
    [[ -f "$release/.release" && "$(cat "$release/.release")" == "$stamp" ]] &&
    [[ "$(readlink "$CURRENT" 2>/dev/null)" == "releases/$sha" ]] &&
    systemctl --user is-active --quiet "$UNIT"; then
    fresh=0
  fi

  local vhost_before="" vhost_after=""
  [[ -f "$VHOST_SRC" ]] && vhost_before="$(sha256sum <"$VHOST_SRC")"
  if ((fresh)); then
    git -C "$SRC" checkout --quiet --force --detach "$target"
    clean_checkout
  fi
  [[ -f "$VHOST_SRC" ]] && vhost_after="$(sha256sum <"$VHOST_SRC")"
  echo "    $REF at $sha: $(git -C "$SRC" log -1 --format=%s)"

  if ((INSTALL)); then
    step "install: postgres role and database $DB_NAME"
    install_db
    if [[ -z "$REHEARSE" ]]; then
      step "install: linger (the unit starts at boot)"
      if [[ "$(loginctl show-user "$EXPECTED_USER" -p Linger --value 2>/dev/null)" == "yes" ]]; then
        echo "    Linger=yes"
      else
        sudo -n loginctl enable-linger "$EXPECTED_USER"
        echo "    enabled"
      fi
    fi
  fi
  [[ -f "$ENV_FILE" ]] || die 3 "no $ENV_FILE — run $APP/deploy/prod.sh --install first"

  if ((!fresh)); then
    step "build: releases/$sha is current and $UNIT is up — nothing to rebuild"
  else
    step "npm ci (repository root)"
    (cd "$SRC" && timeout 900 npm ci --no-audit --no-fund --loglevel=error)
    # The workspace packages first (core, then server and react), then the example:
    # the backend imports @jsudc/server and @jsudc/core from their dist/.
    step "npm run build (packages, then the example)"
    (cd "$SRC" && timeout 900 npm run build)
    local built
    for built in packages/core/dist/index.js packages/server/dist/index.js packages/react/dist/index.js "$APP/frontend/dist/index.html"; do
      [[ -f "$SRC/$built" ]] || die 1 "the build left no $built"
    done
    step "npm run db:migrate -w @jsudc/backend"
    (cd "$SRC" && timeout 120 npm run db:migrate -w @jsudc/backend)
  fi

  if ((RESET_SEED)); then
    step "npm run seed -- --reset"
    echo "WARNING: --reset-seed — every database collection is reseeded; edits made on the site are lost." >&2
    (cd "$SRC" && timeout 300 npm run seed -- --reset)
  elif ((fresh)); then
    step "npm run seed (new collections only)"
    (cd "$SRC" && timeout 300 npm run seed)
  fi

  if ((fresh)); then
    step "release releases/$sha"
    local next="$release.new"
    rm -rf "$next"
    cp -a "$APP_DIR/frontend/dist" "$next"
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
    if [[ "$(readlink "$CURRENT" 2>/dev/null)" != "releases/$sha" ]]; then
      touch "$release"
      swap "$sha"
    fi
    echo "    current -> releases/$sha"

    step "systemd user unit $UNIT"
    install_unit
    timeout 60 systemctl --user restart "$UNIT"
    echo "    restarted"
  fi

  step "nginx vhost"
  if [[ -n "$REHEARSE" ]]; then
    rehearse_nginx
  elif ((INSTALL)); then
    install_vhost
  elif [[ "$(readlink -f "$VHOST_ENABLED" 2>/dev/null)" != "$VHOST_SRC" ]]; then
    die 1 "$VHOST_ENABLED is not linked to $VHOST_SRC; run $APP/deploy/prod.sh --install"
  elif [[ "$vhost_before" != "$vhost_after" ]]; then
    sudo -n nginx -t
    sudo -n systemctl reload nginx
    echo "    the vhost changed, nginx reloaded"
  else
    echo "    unchanged"
  fi

  step "prune releases (keep $KEEP)"
  local old
  # newest first by the time each release became current; never the current one
  find "$RELEASES" -mindepth 1 -maxdepth 1 -type d -printf '%T@ %p\n' | sort -rn | cut -d' ' -f2- |
    tail -n +$((KEEP + 1)) | while read -r old; do
    [[ "$old" == "$RELEASES/$sha" ]] && continue
    echo "    removing releases/${old##*/}"
    rm -rf "$old"
  done

  check

  echo
  git -C "$SRC" log -1 --format='HEAD %h %s (%ci)'
  if [[ -n "$REHEARSE" ]]; then
    echo "prod.sh: REHEARSAL in $ROOT serves $REF at $sha on $HTTP (Host: $SITE)"
  else
    echo "prod.sh: https://$SITE serves $REF at $sha  (TLS at the edge; this VM answers on :80)"
  fi
}

# git clean -x also removes ignored files. Kept: every node_modules (the installed
# deps), the credentials and the SQLite example's file (backend/data/tasks.db, its
# rows are the demo users' edits). The patterns are anchored at the repository root:
# an unanchored backend/.env would match nothing now that the app is in $APP.
clean_checkout() {
  git -C "$SRC" clean --quiet -ffdx -e node_modules -e "/$APP/backend/.env" -e "/$APP/backend/data"
}

# The first run after the move to the monorepo: src/ is still a clone of
# $OLD_REPO. Clone the monorepo beside it, then swap the directories, carry
# backend/.env and backend/data over, and re-link the unit and the vhost at once
# (their links pointed into the old src/deploy/ and would dangle). The old
# checkout stays as src.jsudc-example-<sha>: it still has its .env, so a rollback
# is a rename and two links (see the report of TCK6WKYM3N).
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
  aside="$ROOT/src.jsudc-example-$old_sha"
  step "migrate: $SRC is a clone of $OLD_REPO at $old_sha — moving to $REPO_URL"
  [[ ! -e "$aside" ]] || die 1 "$aside exists already; look at it, then remove or rename it"

  # Everything that can fail runs before the old checkout is touched.
  rm -rf "$new"
  timeout 300 git clone --quiet "$REPO_URL" "$new"
  local f
  for f in "$APP/deploy/nginx/$SITE.conf" "$APP/deploy/systemd/jsudc-prod.service"; do
    [[ -f "$new/$f" ]] || die 1 "the fresh clone has no $f; $SRC was not touched ($new is left to look at)"
  done
  if [[ -f "$SRC/backend/.env" ]]; then
    cp -p "$SRC/backend/.env" "$new/$APP/backend/.env"
    chmod 600 "$new/$APP/backend/.env"
    echo "    copied backend/.env -> src/$APP/backend/.env (mode 600; the old checkout keeps its copy)"
  else
    echo "    the old checkout has no backend/.env (run with --install to create one)"
  fi

  mv -T "$SRC" "$aside"
  mv -T "$new" "$SRC"
  echo "    src/ -> ${aside##*/} (kept: the rollback), the fresh clone -> src/"
  if [[ -d "$aside/backend/data" ]]; then
    # Moved, not copied: one SQLite file, the one the demo users edit. Same file
    # system, so the running backend keeps writing to the same inode until restart.
    mv -T "$aside/backend/data" "$DATA_DIR"
    echo "    moved backend/data -> src/$APP/backend/data"
  fi

  if [[ -z "$REHEARSE" ]]; then
    # The old links point into the moved checkout: re-link them now, not after the build.
    if [[ -L "$UNIT_DST" ]]; then
      ln -sfn "$UNIT_SRC" "$UNIT_DST"
      timeout 30 systemctl --user daemon-reload
      echo "    $UNIT_DST -> $UNIT_SRC (the running backend is restarted after the build)"
    fi
    if [[ -L "$VHOST_AVAILABLE" ]]; then
      sudo -n ln -sfn "$VHOST_SRC" "$VHOST_AVAILABLE"
      sudo -n nginx -t ||
        die 1 "nginx -t failed after re-linking $VHOST_AVAILABLE -> $VHOST_SRC; roll back as in the report"
      sudo -n systemctl reload nginx
      echo "    $VHOST_AVAILABLE -> $VHOST_SRC, nginx reloaded"
    fi
  fi
}

# The bin dir of the newest nvm v24, or nothing.
newest_node24() {
  find "$HOME/.nvm/versions/node" -mindepth 1 -maxdepth 1 -type d -name 'v24.*' 2>/dev/null |
    sort -V | tail -n 1 | sed 's:$:/bin:'
}

# $NODE_LINK -> the newest installed nvm v24 (installs one when there is none).
pick_node() {
  local bin
  bin="$(newest_node24)"
  if [[ -z "$bin" || ! -x "$bin/node" ]]; then
    [[ -s "$HOME/.nvm/nvm.sh" ]] || die 1 "no Node 24 under ~/.nvm and no nvm to install one"
    echo "    no Node 24 under ~/.nvm — nvm install 24"
    # shellcheck source=/dev/null
    (. "$HOME/.nvm/nvm.sh" && timeout 600 nvm install 24 >/dev/null)
    bin="$(newest_node24)"
    [[ -n "$bin" && -x "$bin/node" ]] || die 1 "nvm install 24 left no node"
  fi
  if [[ "$(readlink "$NODE_LINK" 2>/dev/null)" != "$bin" ]]; then
    ln -sfn "$bin" "$ROOT/.node.tmp"
    mv -T "$ROOT/.node.tmp" "$NODE_LINK"
  fi
}

# Role $DB_USER and database $DB_NAME on the local server, the password in $ENV_FILE.
# An existing .env is kept; a missing one gets a fresh password set on the role.
install_db() {
  local have_role have_db pw
  have_role="$(sql -c "select 1 from pg_roles where rolname = '$DB_USER'")"
  have_db="$(sql -c "select 1 from pg_database where datname = '$DB_NAME'")"
  if [[ -f "$ENV_FILE" && "$have_role" == 1 ]]; then
    echo "    $ENV_FILE exists and role $DB_USER exists — kept"
  else
    pw="$(openssl rand -hex 24)"
    if [[ "$have_role" == 1 ]]; then
      echo "    role $DB_USER exists but $ENV_FILE is missing — new password"
      sql -c "alter role $DB_USER with login password '$pw'"
    else
      echo "    create role $DB_USER"
      sql -c "create role $DB_USER with login password '$pw'"
    fi
    mkdir -p "$(dirname "$ENV_FILE")"
    (
      umask 077
      printf '# written by %s/deploy/prod.sh --install on %s; read by the backend and drizzle-kit (backend/src/config.ts)\nDATABASE_URL=postgresql://%s:%s@127.0.0.1/%s\n' \
        "$APP" "$(date -Is)" "$DB_USER" "$pw" "$DB_NAME" >"$ENV_FILE"
    )
    chmod 600 "$ENV_FILE"
    echo "    wrote $ENV_FILE (mode 600)"
  fi
  if [[ "$have_db" == 1 ]]; then
    echo "    database $DB_NAME exists"
  else
    echo "    create database $DB_NAME owner $DB_USER"
    sql -c "create database $DB_NAME owner $DB_USER"
  fi
  # datlocprovider is a "char": c = libc, i = ICU, b = builtin.
  local collation
  collation="$(sql -c "select datcollate || ' (provider ' || datlocprovider::text || ')' from pg_database where datname = '$DB_NAME'")" ||
    die 1 "cannot read the collation of $DB_NAME"
  echo "    collation: $collation"
}

# ~/.config/systemd/user/jsudc-prod.service -> $UNIT_SRC, enabled (started by the caller).
# A rehearsal renders the unit instead: production's paths -> $ROOT, its port -> $PORT.
install_unit() {
  mkdir -p "$(dirname "$UNIT_DST")"
  if [[ -n "$REHEARSE" ]]; then
    sed -e "s#$PROD_ROOT#$ROOT#g" -e "s#^Environment=PORT=.*#Environment=PORT=$PORT#" \
      -e "s#^Description=.*#Description=REHEARSAL of jsudc-prod in $ROOT (127.0.0.1:$PORT)#" \
      "$UNIT_SRC" >"$UNIT_DST"
  else
    if [[ -f "$UNIT_DST" && ! -L "$UNIT_DST" ]]; then
      echo "    $UNIT_DST is a regular file, keeping it as $UNIT_DST.bak"
      mv -f "$UNIT_DST" "$UNIT_DST.bak"
    fi
    ln -sfn "$UNIT_SRC" "$UNIT_DST"
  fi
  timeout 30 systemctl --user daemon-reload
  timeout 30 systemctl --user enable --quiet "$UNIT"
  if [[ -n "$REHEARSE" ]]; then
    echo "    $UNIT_DST rendered from $UNIT_SRC (enabled)"
  else
    echo "    $UNIT_DST -> $UNIT_SRC (enabled)"
  fi
}

# sites-available/examples.jsudc.dev -> $VHOST_SRC, sites-enabled -> sites-available.
# The hand-written "coming soon" vhost that was there stays beside it as
# $VHOST_AVAILABLE.coming-soon (nginx includes only sites-enabled/*); its page in
# /var/www/examples.jsudc.dev is not touched.
install_vhost() {
  [[ -f "$VHOST_SRC" ]] || die 1 "no $VHOST_SRC in the checkout"
  if [[ -f "$VHOST_AVAILABLE" && ! -L "$VHOST_AVAILABLE" ]]; then
    echo "    keeping the previous regular file as $VHOST_AVAILABLE.coming-soon"
    sudo -n mv -f "$VHOST_AVAILABLE" "$VHOST_AVAILABLE.coming-soon"
  fi
  sudo -n ln -sfn "$VHOST_SRC" "$VHOST_AVAILABLE"
  sudo -n ln -sfn "$VHOST_AVAILABLE" "$VHOST_ENABLED"
  sudo -n nginx -t
  sudo -n systemctl reload nginx
  echo "    $VHOST_ENABLED -> $VHOST_AVAILABLE -> $VHOST_SRC, nginx reloaded"
}

# --rehearse: the vhost of the checkout with production's paths, ports and logs
# replaced, served by an nginx of this user (started, or reloaded when running).
rehearse_nginx() {
  local nginx_bin port="${HTTP##*:}"
  nginx_bin="$(command -v nginx || echo /usr/sbin/nginx)"
  mkdir -p "$NGINX_DIR/tmp"
  sed -e "s#$PROD_ROOT#$ROOT#g" -e "s#127\.0\.0\.1:5100#127.0.0.1:$PORT#g" \
    -e "s#^\( *\)listen 80;#\1listen 127.0.0.1:$port;#" -e '/listen \[::\]:80;/d' \
    -e "s#/var/log/nginx/#$NGINX_DIR/#g" "$VHOST_SRC" >"$NGINX_DIR/$SITE.conf"
  cat >"$NGINX_DIR/nginx.conf" <<NGINX
# REHEARSAL nginx for $ROOT, written by prod.sh --rehearse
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
    include $NGINX_DIR/$SITE.conf;
}
NGINX
  local -a ngx=("$nginx_bin" -p "$NGINX_DIR" -c "$NGINX_DIR/nginx.conf" -e "$NGINX_DIR/error.log")
  "${ngx[@]}" -t -q || die 1 "the rendered vhost $NGINX_DIR/$SITE.conf does not pass nginx -t"
  if [[ -f "$NGINX_DIR/nginx.pid" ]] && kill -0 "$(cat "$NGINX_DIR/nginx.pid")" 2>/dev/null; then
    "${ngx[@]}" -s reload
    echo "    $NGINX_DIR/$SITE.conf rendered from $VHOST_SRC, nginx -t ok, reloaded (pid $(cat "$NGINX_DIR/nginx.pid"))"
  else
    "${ngx[@]}"
    echo "    $NGINX_DIR/$SITE.conf rendered from $VHOST_SRC, nginx -t ok, started on $HTTP"
  fi
}

rehearse_down() {
  step "rehearsal down: $UNIT, the nginx in $NGINX_DIR, database $DB_NAME"
  timeout 60 systemctl --user disable --now --quiet "$UNIT" 2>/dev/null || true
  rm -f "$UNIT_DST"
  timeout 30 systemctl --user daemon-reload
  if [[ -f "$NGINX_DIR/nginx.pid" ]] && kill -0 "$(cat "$NGINX_DIR/nginx.pid")" 2>/dev/null; then
    "$(command -v nginx || echo /usr/sbin/nginx)" -p "$NGINX_DIR" -c "$NGINX_DIR/nginx.conf" -e "$NGINX_DIR/error.log" -s stop
  fi
  sql -c "drop database if exists $DB_NAME"
  sql -c "drop role if exists $DB_USER"
  echo "    done ($ROOT itself is left)"
}

# Point `current` at releases/<name> with one rename(2): no moment without it.
swap() {
  ln -sfn "releases/$1" "$ROOT/.current.tmp"
  mv -T "$ROOT/.current.tmp" "$CURRENT"
}

udc() { # udc <action> <json body> — POST through nginx, prints the answer
  curl -sS -m 15 -X POST "$HTTP/udc/$1" \
    -H "Host: $SITE" -H 'content-type: application/json' -d "$2"
}

check() {
  step "waiting for /healthz through nginx (Host: $SITE, up to 120 s)"
  local deadline=$((SECONDS + 120))
  # The body is checked, not only the status: for a moment after a reload nginx's
  # old workers still answer, and the "coming soon" vhost gave every path a 200.
  until curl -fsS -m 5 -H "Host: $SITE" "$HTTP/healthz" 2>/dev/null |
    jq -e '.ok == true' >/dev/null 2>&1; do
    ((SECONDS < deadline)) ||
      die 5 "/healthz did not answer within 120 s — journalctl --user -u $UNIT -n 100; tail /var/log/nginx/$SITE.error.log"
    sleep 2
  done
  echo "    ok after $((120 - (deadline - SECONDS))) s"

  step "GET /udc/companies through nginx is the built app"
  local page
  page="$(curl -fsS -m 15 -H "Host: $SITE" "$HTTP/udc/companies" 2>/dev/null || true)"
  grep -q 'src="/assets/' <<<"$page" ||
    die 5 "GET /udc/companies is not the built index.html (no /assets/ bundle in it): $(head -c 300 <<<"$page")"
  echo "    200, the SPA fallback with the hashed bundles"

  step "POST /udc/collections"
  local answer
  answer="$(udc collections '{}')" || die 5 "POST /udc/collections failed"
  [[ "$(jq -r '.kind' <<<"$answer")" == "udc.collections.ok" ]] ||
    die 5 "POST /udc/collections answered: $(head -c 500 <<<"$answer")"
  jq -r '.payload.collections[] | "  \(.name)  (\(.source_kind))"' <<<"$answer"

  step "POST /udc/list limit 1 on every postgres_jsonb collection"
  local failed=0 name body reply kind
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

  if [[ -n "$REHEARSE" ]]; then
    step "https://$SITE/healthz through the edge — skipped in a rehearsal"
    return
  fi
  step "https://$SITE/healthz through the edge"
  curl -fsS -m 30 "https://$SITE/healthz" 2>/dev/null | jq -e '.ok == true' >/dev/null 2>&1 ||
    die 6 "this VM answers but https://$SITE/healthz does not: the edge does not route $SITE here"
  echo "    ok"
}

main
exit
