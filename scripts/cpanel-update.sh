#!/bin/bash
# Runs on the cPanel host: at once when GitHub says that a package is ready
# (server/updateCheck.ts, with --wait), and from cron in case that call is lost.
# Pulls the newest package that GitHub
# Actions built (branch cpanel-build), installs it and restarts the app. If the
# new version does not answer, it puts the previous one back.
# Settings are environment variables only so that the script can be tested.

export PATH="$PATH:/usr/local/bin:/usr/bin:/bin:/usr/local/cpanel/3rdparty/bin"
APP="${APP:-$HOME/masdar}"
WORK="${WORK:-$HOME/masdar-updates}"
REPO="${REPO:-https://github.com/nabeel421est/Masdarpos-delvry.git}"
BRANCH="${BRANCH:-cpanel-build}"
HEALTH_URL="${HEALTH_URL:-https://masdarpos.online/healthz}"
NODE_ENV_FILE="${NODE_ENV_FILE:-$HOME/nodevenv/$(basename "$APP")/22/bin/activate}"
TRIES="${TRIES:-24}"

log() { echo "$(date '+%F %T') $*" >>"$WORK/update.log"; }
health() { curl -fsS -m 10 "$HEALTH_URL" 2>/dev/null; }

install_packages() {
  (
    # shellcheck disable=SC1090
    [ -f "$NODE_ENV_FILE" ] && . "$NODE_ENV_FILE"
    cd "$APP" && npm install --omit=dev --no-audit --no-fund
  ) >>"$WORK/update.log" 2>&1
}

restart() { mkdir -p "$APP/tmp" && touch "$APP/tmp/restart.txt"; }

wait_for() { # $1: text that the health answer must contain
  local i
  for ((i = 0; i < TRIES; i++)); do
    sleep 5
    case "$(health)" in *"$1"*) return 0 ;; esac
  done
  return 1
}

# Everything that an update may replace. node_modules, tmp, the sign-in key
# and the logs are not part of the package and are never touched.
PARTS="app.cjs package.json package-lock.json version.txt client dist drizzle scripts"

roll_back() {
  log "putting the previous version back"
  local part
  for part in $PARTS; do
    if [ -e "$WORK/previous/$part" ]; then
      rm -rf "${APP:?}/$part" && cp -a "$WORK/previous/$part" "$APP/$part"
    else
      rm -rf "${APP:?}/$part"
    fi
  done
  [ "$1" = packages ] && install_packages
  restart
}

main() {
  umask 022
  mkdir -p "$WORK" && cd "$WORK" || exit 1
  exec 8>"$WORK/waiting" 9>"$WORK/lock"
  if [ "$1" = --wait ]; then
    # One run may wait for the one in progress, so that a newer package is not missed.
    flock -n 8 || exit 0
    flock -w 300 9 || exit 0
    flock -u 8
  else
    flock -n 9 || exit 0
  fi
  [ -f update.log ] && [ "$(wc -c <update.log)" -gt 1000000 ] && mv update.log update.old.log

  local new done_ part version packages="" healthy=""
  new="$(git ls-remote "$REPO" "refs/heads/$BRANCH" 2>>update.log | cut -f1)"
  [ -n "$new" ] || exit 0
  done_="$(cat last 2>/dev/null)"
  [ "$new" = "$done_" ] && exit 0

  log "found $new"
  rm -rf next && git clone -q --depth 1 --branch "$BRANCH" "$REPO" next 2>>update.log || { log "download failed"; exit 1; }
  new="$(git -C next rev-parse HEAD)"
  rm -rf next/.git
  version="$(cat next/version.txt 2>/dev/null)"
  for part in app.cjs package.json package-lock.json dist/index.js scripts/start.mjs version.txt; do
    [ -s "next/$part" ] || { log "package is incomplete: $part"; echo "$new" >last; exit 1; }
  done

  [ -n "$(health)" ] && healthy=yes
  rm -rf previous && mkdir previous || exit 1
  for part in $PARTS; do
    [ -e "$APP/$part" ] && { cp -a "$APP/$part" previous/ || { log "backup failed"; exit 1; }; }
  done

  cmp -s next/package-lock.json "$APP/package-lock.json" || packages=packages
  # Old browser files stay, so pages that are already open keep working.
  if ! cp -a next/. "$APP/"; then
    log "copy failed"
    roll_back
    exit 1
  fi
  echo "$new" >last
  if [ -n "$packages" ] && ! install_packages; then
    log "npm install failed"
    roll_back packages
    exit 1
  fi
  restart
  if wait_for "\"version\":\"$version\""; then
    log "running $version"
    # Browser files of versions from over a week ago; those of this version are new.
    find "$APP/dist/public/assets" -type f -mtime +7 -delete 2>>update.log
  elif [ -n "$healthy" ]; then
    log "$version did not start"
    roll_back "$packages"
    exit 1
  else
    log "$version installed, but the site was not answering before the update either"
  fi
}

# On one line: an update replaces this file while it runs.
main "$@"; exit
