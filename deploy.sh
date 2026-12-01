#!/usr/bin/env bash
#
# Deploy Byline IT Management to A2 Hosting.
#
# Server (cPanel → Server Information):
#   Host:    az1-ss107.a2hosting.com  (shown as az1-ss107)
#   IP:      106.0.62.75
#   SSH:     port 7822   (A2 does not use port 22)
#   Stack:   cPanel 134, Apache 2.4, CloudLinux
#   Site:    https://itmanagement.bylinelms.com/
#
# cPanel document root for itmanagement.bylinelms.com is the domain folder:
#   /home/bylinelm/itmanagement.bylinelms.com
# index.html and assets/ live in that folder. backend/ is a sibling directory.
# A nested frontend/ directory is not the site Apache serves.
#
# Usage (Git Bash, WSL, macOS, Linux, or GitHub Actions):
#   bash deploy.sh setup      # first-time server check
#   bash deploy.sh deploy     # build, upload, install, restart
#   bash deploy.sh status
#   bash deploy.sh logs
#   bash deploy.sh restart
#   bash deploy.sh verify
#   bash deploy.sh rollback
#
# Overrides:
#   SERVER_USER SERVER_HOST SSH_PORT SERVER_PATH BACKUP_PATH
#   PM2_APP_NAME SSH_IDENTITY KEEP_BACKUPS APP_URL

set -euo pipefail

SERVER_USER="${SERVER_USER:-bylinelm}"
SERVER_HOST="${SERVER_HOST:-itmanagement.bylinelms.com}"
SSH_PORT="${SSH_PORT:-7822}"
SERVER_PATH="${SERVER_PATH:-/home/bylinelm/itmanagement.bylinelms.com}"
BACKUP_PATH="${BACKUP_PATH:-/home/bylinelm/backups}"
PM2_APP_NAME="${PM2_APP_NAME:-it-management-backend}"
SSH_IDENTITY="${SSH_IDENTITY:-}"
KEEP_BACKUPS="${KEEP_BACKUPS:-5}"
APP_URL="${APP_URL:-https://itmanagement.bylinelms.com/}"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STAGE=""
ARCHIVE=""

if [[ -t 1 ]]; then
  BLUE=$'\033[0;34m'; GREEN=$'\033[0;32m'; YELLOW=$'\033[1;33m'; RED=$'\033[0;31m'; NC=$'\033[0m'
else
  BLUE=""; GREEN=""; YELLOW=""; RED=""; NC=""
fi

info()  { printf '%s[INFO]%s %s\n' "$BLUE" "$NC" "$*"; }
ok()    { printf '%s[OK]%s %s\n' "$GREEN" "$NC" "$*"; }
warn()  { printf '%s[WARN]%s %s\n' "$YELLOW" "$NC" "$*"; }
die()   { printf '%s[ERROR]%s %s\n' "$RED" "$NC" "$*" >&2; exit 1; }

cleanup_local() {
  local status=$?
  [[ -n "$STAGE" && -d "$STAGE" ]] && rm -rf "$STAGE"
  [[ -n "$ARCHIVE" && -f "$ARCHIVE" ]] && rm -f "$ARCHIVE"
  exit "$status"
}
trap cleanup_local EXIT

build_ssh() {
  local -a opts=(
    -o ConnectTimeout=20
    -o ServerAliveInterval=30
    -o ServerAliveCountMax=40
    -o StrictHostKeyChecking=accept-new
  )
  if [[ -n "$SSH_IDENTITY" || ! -t 0 ]]; then
    opts+=(-o BatchMode=yes)
  fi
  if [[ -n "$SSH_IDENTITY" ]]; then
    [[ -f "$SSH_IDENTITY" ]] || die "SSH key not found: $SSH_IDENTITY"
    opts+=(-i "$SSH_IDENTITY" -o IdentitiesOnly=yes)
  fi
  SSH_CMD=(ssh -p "$SSH_PORT" "${opts[@]}" "${SERVER_USER}@${SERVER_HOST}")
  SCP_CMD=(scp -P "$SSH_PORT" "${opts[@]}")
}

# Shared prologue for every remote bash -s session. Dollars stay literal;
# the server expands them.
REMOTE_COMMON=$(cat <<'COMMON'
set -euo pipefail
SERVER_PATH="$1"
BACKUP_PATH="$2"
PM2_APP_NAME="$3"
KEEP_BACKUPS="$4"
shift 4

load_node() {
  export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  if [ -s "$NVM_DIR/nvm.sh" ]; then
    set +u
    # shellcheck disable=SC1090
    . "$NVM_DIR/nvm.sh" || true
    set -u
  fi
  prepend_path() {
    if [ -d "$1" ]; then
      PATH="$1:$PATH"
    fi
  }
  prepend_path "$HOME/.npm-global/bin"
  prepend_path "$HOME/.local/bin"
  prepend_path "$HOME/bin"
  prepend_path "/opt/cpanel/ea-nodejs18/bin"
  prepend_path "/opt/cpanel/ea-nodejs20/bin"
  prepend_path "/opt/cpanel/ea-nodejs22/bin"
  prepend_path "/opt/alt/alt-nodejs18/root/usr/bin"
  prepend_path "/opt/alt/alt-nodejs20/root/usr/bin"
  prepend_path "/opt/alt/alt-nodejs22/root/usr/bin"
  export PATH
  hash -r || true
  if command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
    return 0
  fi
  if [ -d "$HOME/nodevenv" ]; then
    for bin in "$HOME"/nodevenv/*/*/bin "$HOME"/nodevenv/*/bin; do
      if [ -x "$bin/node" ]; then
        PATH="$bin:$PATH"
      fi
    done
  fi
  export PATH
  hash -r || true
}

require_runtime() {
  load_node
  command -v node >/dev/null 2>&1 || {
    echo "Node.js 18+ is not on PATH for this SSH session." >&2
    echo "Install it with cPanel → Setup Node.js App, or nvm, then re-run setup." >&2
    exit 1
  }
  command -v npm >/dev/null 2>&1 || { echo "npm is not on PATH." >&2; exit 1; }
  echo "Node $(node -v)  npm $(npm -v)  ($(command -v node))"
}

require_pm2() {
  command -v pm2 >/dev/null 2>&1 || {
    echo "PM2 is not installed for this user." >&2
    echo "Run: bash deploy.sh setup" >&2
    exit 1
  }
}

require_env_file() {
  env_file="$SERVER_PATH/backend/.env"
  if [ ! -f "$env_file" ]; then
    echo "Missing $env_file" >&2
    echo "Create it on the server before deploying. Required keys: MONGO_URI, JWT_SECRET" >&2
    exit 1
  fi
  missing=0
  for key in MONGO_URI JWT_SECRET; do
    if ! grep -Eq "^[[:space:]]*(export[[:space:]]+)?${key}[[:space:]]*=[[:space:]]*[^[:space:]#].*" "$env_file"; then
      echo "backend/.env is missing a value for ${key}" >&2
      missing=1
    fi
  done
  if [ "$missing" -ne 0 ]; then
    echo "Key names in $env_file:" >&2
    grep -E '^[[:space:]]*(export[[:space:]]+)?[A-Za-z_][A-Za-z0-9_]*[[:space:]]*=' "$env_file" \
      | sed -E 's/^[[:space:]]*(export[[:space:]]+)?([A-Za-z0-9_]+).*/\2/' >&2 || true
    echo "Add MONGO_URI and JWT_SECRET to that file. This deploy does not upload .env." >&2
    exit 1
  fi
  chmod 600 "$env_file"
}

install_backend_deps() {
  cd "$SERVER_PATH/backend"
  rm -rf node_modules
  if ! npm install --omit=dev --no-audit --no-fund; then
    npm install --production --no-audit --no-fund
  fi
}

reload_pm2() {
  cd "$SERVER_PATH"
  pm2 startOrReload ecosystem.config.js --env production --update-env
  pm2 save || echo "WARN: pm2 save failed. Add a cPanel cron: @reboot sleep 20 && $(command -v pm2) resurrect"
}

wait_for_api() {
  pid="$(pm2 pid "$PM2_APP_NAME" 2>/dev/null | tr -d '[:space:]' || true)"
  if [ -z "$pid" ] || [ "$pid" = "0" ]; then
    echo "PM2 did not keep $PM2_APP_NAME online." >&2
    pm2 status || true
    pm2 logs "$PM2_APP_NAME" --lines 40 --nostream || true
    return 1
  fi
  if [ ! -f "$SERVER_PATH/frontend/index.html" ]; then
    echo "frontend/index.html is missing. Document root will be empty." >&2
    return 1
  fi
  if ! command -v curl >/dev/null 2>&1; then
    echo "API process is online (curl is not installed, skipped HTTP check)."
    return 0
  fi
  attempt=1
  while [ "$attempt" -le 15 ]; do
    code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 http://127.0.0.1:5001/api/auth || true)"
    if [ -n "$code" ] && [ "$code" != "000" ]; then
      echo "API is accepting connections on 127.0.0.1:5001 (HTTP $code)."
      return 0
    fi
    sleep 2
    attempt=$((attempt + 1))
  done
  echo "API did not open port 5001." >&2
  pm2 logs "$PM2_APP_NAME" --lines 40 --nostream || true
  return 1
}

# Apache serves $SERVER_PATH/index.html. The build is staged in frontend/,
# which is a subdirectory of that document root and is not the public site.
publish_document_root() {
  src="$SERVER_PATH/frontend"
  if [ ! -f "$SERVER_PATH/index.html" ]; then
    echo "No index.html in $SERVER_PATH. The document root is $SERVER_PATH/frontend."
    return 0
  fi
  if [ ! -f "$src/index.html" ]; then
    echo "Built frontend is missing at $src/index.html" >&2
    return 1
  fi
  echo "Publishing the build into the document root $SERVER_PATH"

  if [ -d "$src/assets" ]; then
    rm -rf "$SERVER_PATH/assets.new"
    cp -a "$src/assets" "$SERVER_PATH/assets.new"
    find "$SERVER_PATH/assets.new" -type d -exec chmod 755 {} +
    find "$SERVER_PATH/assets.new" -type f -exec chmod 644 {} +
    rm -rf "$SERVER_PATH/assets.old"
    if [ -d "$SERVER_PATH/assets" ]; then
      mv "$SERVER_PATH/assets" "$SERVER_PATH/assets.old"
    fi
    mv "$SERVER_PATH/assets.new" "$SERVER_PATH/assets"
    rm -rf "$SERVER_PATH/assets.old"
  fi

  if [ -d "$src/scanner" ]; then
    rm -rf "$SERVER_PATH/scanner.new"
    cp -a "$src/scanner" "$SERVER_PATH/scanner.new"
    find "$SERVER_PATH/scanner.new" -type d -exec chmod 755 {} +
    find "$SERVER_PATH/scanner.new" -type f -exec chmod 644 {} +
    rm -rf "$SERVER_PATH/scanner.old"
    if [ -e "$SERVER_PATH/scanner" ]; then
      mv "$SERVER_PATH/scanner" "$SERVER_PATH/scanner.old"
    fi
    mv "$SERVER_PATH/scanner.new" "$SERVER_PATH/scanner"
    rm -rf "$SERVER_PATH/scanner.old"
  fi

  cp "$src/index.html" "$SERVER_PATH/index.html.new"
  chmod 644 "$SERVER_PATH/index.html.new"
  mv -f "$SERVER_PATH/index.html.new" "$SERVER_PATH/index.html"

  for entry in "$src"/*; do
    [ -e "$entry" ] || continue
    name="$(basename "$entry")"
    case "$name" in
      assets|scanner|index.html|.htaccess|backend|frontend|logs|uploads|node_modules) continue ;;
    esac
    rm -rf "$SERVER_PATH/$name"
    cp -a "$entry" "$SERVER_PATH/$name"
    if [ -f "$SERVER_PATH/$name" ]; then
      chmod 644 "$SERVER_PATH/$name"
    elif [ -d "$SERVER_PATH/$name" ]; then
      find "$SERVER_PATH/$name" -type d -exec chmod 755 {} +
      find "$SERVER_PATH/$name" -type f -exec chmod 644 {} +
    fi
  done

  built="$(grep -oE '/assets/index-[^" ]+\.js' "$src/index.html" | head -n 1)"
  live="$(grep -oE '/assets/index-[^" ]+\.js' "$SERVER_PATH/index.html" | head -n 1)"
  if [ -z "$built" ] || [ "$built" != "$live" ]; then
    echo "Document root index.html does not match the build ($built)." >&2
    return 1
  fi
  echo "DOCROOT_ASSET=$live"
}

create_backup() {
  mkdir -p "$BACKUP_PATH"
  if [ ! -f "$SERVER_PATH/backend/server.js" ]; then
    echo "No existing release to back up."
    return 0
  fi
  local stamp dest
  stamp="$(date +%Y%m%d_%H%M%S)"
  dest="$BACKUP_PATH/backup_${stamp}"
  mkdir -p "$dest"
  local -a tar_args
  tar_args=(
    -C "$SERVER_PATH"
    -czf "$dest/app.tar.gz"
    --exclude=backend/node_modules
    --exclude=backend/logs
    backend
  )
  if [ -d "$SERVER_PATH/frontend" ]; then
    tar_args+=(frontend)
  fi
  if [ -f "$SERVER_PATH/ecosystem.config.js" ]; then
    tar_args+=(ecosystem.config.js)
  fi
  # The live site is the domain folder itself, not the nested frontend/ directory.
  if [ -f "$SERVER_PATH/index.html" ]; then
    tar_args+=(index.html)
  fi
  if [ -d "$SERVER_PATH/assets" ]; then
    tar_args+=(assets)
  fi
  if [ -d "$SERVER_PATH/scanner" ]; then
    tar_args+=(scanner)
  fi
  if [ -f "$SERVER_PATH/.htaccess" ]; then
    tar_args+=(.htaccess)
  fi
  tar "${tar_args[@]}"
  # Publish only after the archive is written, so a failed tar cannot be restored.
  backup_dir="$dest"
  echo "Backup: $backup_dir"
}

restore_backup() {
  local latest
  if [ ! -d "$BACKUP_PATH" ]; then
    echo "No backup is available to restore." >&2
    return 1
  fi
  latest="$(find "$BACKUP_PATH" -mindepth 1 -maxdepth 1 -type d -name 'backup_*' ! -name '*.restored' | sort | tail -n 1)"
  if [ -z "${latest}" ] || [ ! -f "$latest/app.tar.gz" ]; then
    echo "No backup is available to restore." >&2
    return 1
  fi
  echo "Restoring $latest"
  tar -xzf "$latest/app.tar.gz" -C "$SERVER_PATH"
  install_backend_deps
  reload_pm2
  RESTORED_FROM="$latest"
  echo "Restored $latest"
}

prune_backups() {
  [ -d "$BACKUP_PATH" ] || return 0
  find "$BACKUP_PATH" -mindepth 1 -maxdepth 1 -type d -name 'backup_*' | sort | head -n -"${KEEP_BACKUPS}" | while read -r old; do
    [ -n "$old" ] || continue
    echo "Removing old backup $old"
    rm -rf "$old"
  done
}
COMMON
)

run_remote() {
  local body="$1"
  shift
  local script="${REMOTE_COMMON}"$'\n'"${body}"
  printf '%s\n' "$script" | "${SSH_CMD[@]}" bash -s -- \
    "$SERVER_PATH" "$BACKUP_PATH" "$PM2_APP_NAME" "$KEEP_BACKUPS" "$@"
}

check_local_tools() {
  local missing=0 tool
  for tool in node npm tar ssh scp; do
    if ! command -v "$tool" >/dev/null 2>&1; then
      warn "Missing local command: $tool"
      missing=1
    fi
  done
  [[ "$missing" -eq 0 ]] || die "Install the missing tools, then run this script again."
  info "Local Node $(node -v)"
}

check_ssh() {
  info "Connecting to ${SERVER_USER}@${SERVER_HOST} port ${SSH_PORT}"
  "${SSH_CMD[@]}" "echo connected" >/dev/null \
    || die "SSH failed. In cPanel enable SSH Access, authorize this key, and use port ${SSH_PORT}."
  ok "SSH connection ok"
}

build_release() {
  info "Installing dependencies from package-lock.json"
  cd "$ROOT_DIR"
  [[ -f package-lock.json ]] || die "package-lock.json is missing from the repo root."
  npm ci

  info "Building frontend"
  ( cd "$ROOT_DIR/frontend" && npm run build )
  [[ -f "$ROOT_DIR/frontend/dist/index.html" ]] || die "Frontend build did not produce dist/index.html"

  info "Building scanner at /scanner/"
  ( cd "$ROOT_DIR/scanner" && npm run build -- --base=/scanner/ )
  [[ -f "$ROOT_DIR/scanner/dist/index.html" ]] || die "Scanner build did not produce dist/index.html"

  STAGE="$(mktemp -d)"
  mkdir -p "$STAGE/backend" "$STAGE/frontend/scanner"

  tar --exclude=node_modules --exclude=.env --exclude='.env.*' \
      --exclude=logs --exclude=uploads --exclude=coverage \
      -C "$ROOT_DIR/backend" -cf - . | tar -C "$STAGE/backend" -xf -
  sed "s#/home/bylinelm/itmanagement.bylinelms.com#${SERVER_PATH}#g" \
    "$ROOT_DIR/ecosystem.config.js" > "$STAGE/ecosystem.config.js"
  tar -C "$ROOT_DIR/frontend/dist" -cf - . | tar -C "$STAGE/frontend" -xf -
  cp "$ROOT_DIR/frontend/.htaccess" "$STAGE/frontend/.htaccess"
  tar -C "$ROOT_DIR/scanner/dist" -cf - . | tar -C "$STAGE/frontend/scanner" -xf -

  ARCHIVE="${TMPDIR:-/tmp}/it-deploy-$(date +%Y%m%d_%H%M%S)-$$.tar.gz"
  tar -C "$STAGE" -czf "$ARCHIVE" .
  ok "Package $(du -h "$ARCHIVE" | awk '{print $1}')"
}

cmd_setup() {
  check_local_tools
  check_ssh
  run_remote "$(cat <<'REMOTE'
require_runtime
mkdir -p "$SERVER_PATH/backend/logs" "$SERVER_PATH/backend/uploads" "$SERVER_PATH/frontend" "$BACKUP_PATH"
if ! command -v pm2 >/dev/null 2>&1; then
  echo "Installing PM2 into $HOME/.npm-global"
  mkdir -p "$HOME/.npm-global"
  npm config set prefix "$HOME/.npm-global"
  export PATH="$HOME/.npm-global/bin:$PATH"
  npm install -g pm2
fi
echo "PM2 $(pm2 -v) ($(command -v pm2))"
if [ ! -f "$SERVER_PATH/backend/.env" ]; then
  echo "Create $SERVER_PATH/backend/.env with MONGO_URI and JWT_SECRET before the first deploy."
  exit 1
fi
require_env_file
echo "Document root (cPanel → Domains): $SERVER_PATH"
echo "cPanel cron so PM2 returns after a reboot (pm2 startup needs root, which A2 shared hosting does not grant):"
echo "@reboot sleep 20 && $(command -v pm2) resurrect"
echo "Setup looks good."
REMOTE
)"
}

cmd_deploy() {
  check_local_tools
  check_ssh
  build_release
  local remote_archive
  remote_archive="$(basename "$ARCHIVE")"
  info "Uploading ${remote_archive}"
  "${SCP_CMD[@]}" "$ARCHIVE" "${SERVER_USER}@${SERVER_HOST}:/tmp/${remote_archive}"
  info "Installing on the server"
  local remote_log built live public_html
  remote_log="$(mktemp)"
  if ! run_remote "$(cat <<'REMOTE'
archive="${1:-}"
[ -n "$archive" ] && [ -f "/tmp/$archive" ] || { echo "Upload missing: /tmp/$archive" >&2; exit 1; }

lockdir="$SERVER_PATH/.deploy.lock"
if [ -d "$lockdir" ] && [ -n "$(find "$lockdir" -maxdepth 0 -mmin +30)" ]; then
  rm -rf "$lockdir"
fi
if ! mkdir "$lockdir" 2>/dev/null; then
  echo "Another deployment is running. Remove $lockdir on the server if that run died." >&2
  exit 1
fi

backup_dir=""
tmp=""
finished=0
cleanup() {
  status=$?
  if [ "$finished" -ne 1 ] && [ -n "$backup_dir" ] && [ -f "$backup_dir/app.tar.gz" ]; then
    echo "Deploy failed. Restoring $backup_dir"
    tar -xzf "$backup_dir/app.tar.gz" -C "$SERVER_PATH" || true
    if [ -f "$SERVER_PATH/backend/package.json" ]; then
      rm -rf "$SERVER_PATH/backend/node_modules"
      (cd "$SERVER_PATH/backend" && npm install --omit=dev --no-audit --no-fund) || \
        (cd "$SERVER_PATH/backend" && npm install --production --no-audit --no-fund) || true
    fi
    if [ -f "$SERVER_PATH/ecosystem.config.js" ] && command -v pm2 >/dev/null 2>&1; then
      (cd "$SERVER_PATH" && pm2 startOrReload ecosystem.config.js --env production --update-env) || true
    fi
  fi
  [ -n "$archive" ] && rm -f "/tmp/$archive"
  [ -n "$tmp" ] && rm -rf "$tmp"
  rm -rf "$lockdir" "$SERVER_PATH/frontend.new" "$SERVER_PATH/frontend.old" \
    "$SERVER_PATH/assets.new" "$SERVER_PATH/assets.old" \
    "$SERVER_PATH/scanner.new" "$SERVER_PATH/scanner.old" \
    "$SERVER_PATH/index.html.new"
  exit "$status"
}
trap cleanup EXIT

require_runtime
require_pm2
require_env_file
mkdir -p "$SERVER_PATH/backend/logs" "$SERVER_PATH/backend/uploads" "$SERVER_PATH/frontend" "$BACKUP_PATH"
create_backup

tmp="$(mktemp -d)"
tar -xzf "/tmp/$archive" -C "$tmp"

if [ -f "$SERVER_PATH/package.json" ] && grep -q '"workspaces"' "$SERVER_PATH/package.json"; then
  rm -f "$SERVER_PATH/package.json"
fi

saved_htaccess=""
if [ -f "$SERVER_PATH/frontend/.htaccess" ]; then
  saved_htaccess="$(mktemp)"
  cp "$SERVER_PATH/frontend/.htaccess" "$saved_htaccess"
fi

mkdir -p "$SERVER_PATH/backend"
tar --exclude=node_modules --exclude=.env --exclude=uploads --exclude=logs \
  -C "$tmp/backend" -cf - . | tar -C "$SERVER_PATH/backend" -xf -
cp "$tmp/ecosystem.config.js" "$SERVER_PATH/ecosystem.config.js"

rm -rf "$SERVER_PATH/frontend.new"
mkdir -p "$SERVER_PATH/frontend.new"
tar -C "$tmp/frontend" -cf - . | tar -C "$SERVER_PATH/frontend.new" -xf -
if [ -n "$saved_htaccess" ]; then
  cp "$saved_htaccess" "$SERVER_PATH/frontend.new/.htaccess"
  rm -f "$saved_htaccess"
fi
find "$SERVER_PATH/frontend.new" -type d -exec chmod 755 {} \;
find "$SERVER_PATH/frontend.new" -type f -exec chmod 644 {} \;
rm -rf "$SERVER_PATH/frontend.old"
if [ -d "$SERVER_PATH/frontend" ]; then
  mv "$SERVER_PATH/frontend" "$SERVER_PATH/frontend.old"
fi
mv "$SERVER_PATH/frontend.new" "$SERVER_PATH/frontend"
rm -rf "$SERVER_PATH/frontend.old"
publish_document_root

install_backend_deps
reload_pm2
wait_for_api
finished=1
prune_backups || true
echo "Release is live."
REMOTE
)" "$remote_archive" | tee "$remote_log"
  then
    rm -f "$remote_log"
    die "Remote deploy failed."
  fi

  built="$(grep -oE '/assets/index-[^" ]+\.js' "$ROOT_DIR/frontend/dist/index.html" | head -n 1 || true)"
  live="$(grep -E '^DOCROOT_ASSET=' "$remote_log" | tail -n 1 | cut -d= -f2- || true)"
  [[ -n "$built" ]] || die "Frontend build did not emit an index asset."
  if [[ -n "$live" && "$built" != "$live" ]]; then
    rm -f "$remote_log"
    die "Document root is serving ${live}, but this build produced ${built}."
  fi
  if [[ -z "$live" ]]; then
    warn "No document-root index.html was updated. The site must be served from ${SERVER_PATH}/frontend."
  fi
  if ! command -v curl >/dev/null 2>&1; then
    warn "curl is not installed here, so ${APP_URL} was not checked."
  else
    public_html="$(curl -fsS --max-time 25 -H 'Cache-Control: no-cache' -H 'Pragma: no-cache' "$APP_URL" || true)"
    public_asset="$(printf '%s\n' "$public_html" | grep -oE '/assets/index-[^" ]+\.js' | head -n 1 || true)"
    if [[ "$built" == "$public_asset" ]]; then
      ok "Live site is serving ${built}"
    elif [[ -n "$live" && "$live" == "$built" ]]; then
      warn "${APP_URL} still returned ${public_asset:-a cached page}. The document root file is ${built}. Purge the host cache if the old page remains."
    else
      rm -f "$remote_log"
      die "The release was uploaded, but ${APP_URL} is still serving ${public_asset:-an old page}. Expected ${built}."
    fi
  fi
  rm -f "$remote_log"
  ok "Deployed ${APP_URL}"
}

cmd_rollback() {
  check_local_tools
  check_ssh
  run_remote "$(cat <<'REMOTE'
require_runtime
require_pm2
RESTORED_FROM=""
restore_backup
wait_for_api
if [ -n "$RESTORED_FROM" ]; then
  mv "$RESTORED_FROM" "${RESTORED_FROM}.restored"
  echo "A second rollback will use the next older backup."
fi
REMOTE
)"
  ok "Rollback finished"
}

cmd_status() {
  check_ssh
  run_remote "$(cat <<'REMOTE'
require_runtime
require_pm2
pm2 status
pm2 describe "$PM2_APP_NAME" || true
REMOTE
)"
}

cmd_logs() {
  check_ssh
  run_remote "$(cat <<'REMOTE'
require_runtime
require_pm2
pm2 logs "$PM2_APP_NAME" --lines 80 --nostream
REMOTE
)"
}

cmd_restart() {
  check_ssh
  run_remote "$(cat <<'REMOTE'
require_runtime
require_pm2
reload_pm2
wait_for_api
REMOTE
)"
  ok "Restarted"
}

cmd_verify() {
  check_ssh
  run_remote "$(cat <<'REMOTE'
require_runtime
require_pm2
require_env_file
wait_for_api
if [ -f "$SERVER_PATH/index.html" ]; then
  built="$(grep -oE '/assets/index-[^" ]+\.js' "$SERVER_PATH/frontend/index.html" | head -n 1)"
  live="$(grep -oE '/assets/index-[^" ]+\.js' "$SERVER_PATH/index.html" | head -n 1)"
  if [ -z "$built" ] || [ "$built" != "$live" ]; then
    echo "Document root $SERVER_PATH/index.html is not the build in frontend/ ($built vs $live)." >&2
    exit 1
  fi
  echo "Document root matches the build ($live)."
elif [ ! -f "$SERVER_PATH/frontend/.htaccess" ]; then
  echo "frontend/.htaccess is missing, so Apache will not proxy /api or serve the SPA fallback." >&2
  exit 1
fi
echo "Frontend, scanner, and API checks passed."
REMOTE
)"
  ok "Verification passed"
}

usage() {
  cat <<EOF
Usage: bash deploy.sh <command>

Commands:
  setup     Create server directories, install PM2, check Node and .env
  deploy    Build frontend and scanner, upload, install, restart PM2
  rollback  Restore the previous backup
  status    Show PM2 status
  logs      Show the last 80 log lines
  restart   Reload the API process
  verify    Confirm the API port, index.html, and .htaccess

SSH target: ${SERVER_USER}@${SERVER_HOST}:${SSH_PORT}
App path:   ${SERVER_PATH}
EOF
}

main() {
  build_ssh
  case "${1:-deploy}" in
    setup)    cmd_setup ;;
    deploy)   cmd_deploy ;;
    rollback) cmd_rollback ;;
    status)   cmd_status ;;
    logs)     cmd_logs ;;
    restart)  cmd_restart ;;
    verify)   cmd_verify ;;
    -h|--help|help) usage ;;
    *) usage; die "Unknown command: $1" ;;
  esac
}

main "$@"
