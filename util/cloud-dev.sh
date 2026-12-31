#!/usr/bin/env bash
# Runs the KlickerUZH apps directly on a cloud session machine, without
# devrouter. Services come from the devcontainer's Compose file. See
# docs/getting-started.md, "Cloud sessions".
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STATE_DIR="$ROOT/.devcontainer/.runtime/cloud-dev"
SERVICES=(postgres redis_exec redis_assessment redis_cache mailhog azurite hatchet)
DOMAIN=klicker.localhost

usage() {
  cat <<'EOF'
Usage: bash util/cloud-dev.sh <command>

  start [profile]     Start the services and the apps of a profile. Profiles are
                      manage (default), pwa, live-quiz and chat; join several
                      with a comma.
  stop                Stop the apps. The services and the database stay.
  exec -- <command>   Run a command with the same environment as the apps.

Logs: .devcontainer/.runtime/cloud-dev/apps.log
EOF
}

die() {
  echo "[cloud-dev] ERROR: $*" >&2
  exit 1
}

log() { echo "[cloud-dev] $*"; }

compose() {
  docker compose --project-name klicker-cloud \
    -f "$ROOT/.devcontainer/docker-compose.yml" \
    -f "$ROOT/.devcontainer/docker-compose.cloud.yml" "$@"
}

add_hosts() {
  grep -q '# klicker cloud-dev' /etc/hosts && return 0
  cat >>/etc/hosts <<EOF
# klicker cloud-dev
127.0.1.1 postgres
127.0.1.2 redis_exec
127.0.1.3 redis_assessment
127.0.1.4 redis_cache
127.0.1.5 mailhog
127.0.1.6 hatchet
127.0.0.1 azurite
127.0.0.1 api.$DOMAIN auth.$DOMAIN pwa.$DOMAIN manage.$DOMAIN control.$DOMAIN chat.$DOMAIN response-api.$DOMAIN
EOF
}

start_services() {
  if ! docker info >/dev/null 2>&1; then
    log 'Starting Docker.'
    setsid nohup dockerd >"$STATE_DIR/dockerd.log" 2>&1 </dev/null &
    for _ in $(seq 30); do
      docker info >/dev/null 2>&1 && break
      sleep 1
    done
    docker info >/dev/null 2>&1 || die "Docker did not start; see $STATE_DIR/dockerd.log"
  fi
  log 'Starting services.'
  compose up --detach --wait "${SERVICES[@]}"
}

load_env() {
  local token names
  # Hatchet writes its client token shortly after it starts.
  for _ in $(seq 60); do
    token="$(compose exec -T hatchet cat /config/authdisabled-token 2>/dev/null | tr -d '[:space:]')" || token=''
    [ -n "$token" ] && break
    sleep 1
  done
  [ -n "$token" ] || die 'Hatchet has no client token. Run "start" first.'

  set -a
  # shellcheck source=/dev/null
  . "$ROOT/.devcontainer/devcontainer.env"
  APP_ORIGIN_API=http://api.$DOMAIN:3000
  APP_ORIGIN_AUTH=http://auth.$DOMAIN:3010
  APP_ORIGIN_PWA=http://pwa.$DOMAIN:3001
  APP_ORIGIN_MANAGE=http://manage.$DOMAIN:3002
  APP_ORIGIN_CONTROL=http://control.$DOMAIN:3003
  APP_ORIGIN_CHAT=http://chat.$DOMAIN:3004
  APP_ORIGIN_ASSESSMENT_API=$APP_ORIGIN_API
  APP_ORIGIN_ASSESSMENT_PWA=$APP_ORIGIN_PWA
  NEXTAUTH_URL=$APP_ORIGIN_AUTH
  COOKIE_DOMAIN=$DOMAIN
  AUTH_LECTURER_ALLOWED_HOSTS=manage.$DOMAIN:3002,control.$DOMAIN:3003
  AUTH_STUDENT_ALLOWED_HOSTS=pwa.$DOMAIN:3001
  CORS_ALLOWED_ORIGINS=$APP_ORIGIN_PWA
  DOC_QUERY_SCOPE_ISSUER=$APP_ORIGIN_CHAT
  NEXT_PUBLIC_API_URL=$APP_ORIGIN_API/api/graphql
  NEXT_PUBLIC_AUTH_URL=$APP_ORIGIN_AUTH
  NEXT_PUBLIC_PWA_URL=$APP_ORIGIN_PWA
  NEXT_PUBLIC_ASSESSMENT_URL=$APP_ORIGIN_PWA
  NEXT_PUBLIC_MANAGE_URL=$APP_ORIGIN_MANAGE
  NEXT_PUBLIC_CONTROL_URL=$APP_ORIGIN_CONTROL
  NEXT_PUBLIC_CONTROL_API_URL=$APP_ORIGIN_CONTROL/api/graphql
  NEXT_PUBLIC_CHAT_URL=$APP_ORIGIN_CHAT
  NEXT_PUBLIC_ADD_RESPONSE_URL=http://response-api.$DOMAIN:7078/AddResponse
  NEXT_PUBLIC_GROWTHBOOK_API_HOST=$APP_ORIGIN_MANAGE/__growthbook__
  BLOB_STORAGE_ACCOUNT_NAME=klickerdev
  BLOB_STORAGE_ACCESS_KEY=dGVzdA==
  BLOB_STORAGE_ACCOUNT_URL=http://localhost:10000/klickerdev
  BLOB_STORAGE_INTERNAL_ACCOUNT_URL=http://localhost:10000/klickerdev
  HATCHET_CLIENT_TOKEN=$token
  NEXT_TELEMETRY_DISABLED=1
  [ -z "${SSL_CERT_FILE:-}" ] || NODE_EXTRA_CA_CERTS=$SSL_CERT_FILE
  # Without these names, gRPC sends Hatchet traffic through the session's HTTPS
  # proxy and the workers fail with "Protocol error".
  names="$(IFS=,; echo "${SERVICES[*]}"),localhost,127.0.0.1,.localhost"
  NO_PROXY="${NO_PROXY:+$NO_PROXY,}$names"
  no_proxy=$NO_PROXY
  set +a
}

prepare_database() {
  local tables
  tables="$(compose exec -T postgres psql -U klicker-prod -d klicker_test -Atc \
    "select count(*) from information_schema.tables where table_schema = 'public'")"
  if [ "$tables" != 0 ]; then
    log 'Keeping the existing database.'
    return 0
  fi
  log 'Creating and seeding the empty database.'
  pnpm --filter @klicker-uzh/prisma run prisma:push:raw
  pnpm --filter @klicker-uzh/prisma-data run seed:raw
}

app_url() {
  case "$1" in
    auth) echo "$APP_ORIGIN_AUTH/api/auth/providers" ;;
    frontend-manage) echo "$APP_ORIGIN_MANAGE/404" ;;
    frontend-pwa) echo "$APP_ORIGIN_PWA/404" ;;
    frontend-control) echo "$APP_ORIGIN_CONTROL/404" ;;
    chat) echo "$APP_ORIGIN_CHAT/api/chatbots" ;;
    response-api) echo "http://response-api.$DOMAIN:7078/healthz" ;;
    backend-docker) echo "$NEXT_PUBLIC_API_URL" ;;
  esac
}

wait_for_apps() {
  local app url pid
  pid="$(cat "$STATE_DIR/apps.pid")"
  for app in backend-docker "$@"; do
    url="$(app_url "$app")"
    [ -n "$url" ] || continue
    # Any HTTP answer proves that the app serves requests.
    until curl --silent --output /dev/null --max-time 60 "$url"; do
      kill -0 "$pid" 2>/dev/null || die "The apps stopped; see $STATE_DIR/apps.log"
      [ "$SECONDS" -lt "$deadline" ] || die "$app did not answer; see $STATE_DIR/apps.log"
      sleep 2
    done
    log "$app answers at $(cut -d/ -f1-3 <<<"$url")"
  done
}

stop_apps() {
  local session
  [ -f "$STATE_DIR/apps.pid" ] || return 0
  session="$(cat "$STATE_DIR/apps.pid")"
  # Turbo gives each task its own process group, but all of them stay in the
  # session that `setsid` created.
  if pgrep -s "$session" -f "turbo|$ROOT" >/dev/null; then
    pkill -TERM -s "$session" || true
    for _ in $(seq 20); do
      pgrep -s "$session" >/dev/null || break
      sleep 1
    done
    pkill -KILL -s "$session" || true
    log 'Apps stopped.'
  fi
  rm -f "$STATE_DIR/apps.pid"
}

start() {
  local filters readiness app deadline
  export DEVROUTER_PROFILE="${1:-manage}"
  # shellcheck source=/dev/null
  . "$ROOT/util/profile-resolver.sh"
  filters="$(profile_turbo_filters)" || die "Unknown profile: $DEVROUTER_PROFILE"
  readiness="$(profile_readiness_apps)"
  [ -n "$filters" ] || die "Profile $DEVROUTER_PROFILE does not name an exact set of apps."

  stop_apps
  add_hosts
  start_services
  load_env

  log 'Installing dependencies.'
  CI=true pnpm install --frozen-lockfile --prefer-offline
  log 'Building packages.'
  pnpm exec turbo run build --env-mode=loose --output-logs=errors-only \
    --filter='./packages/*' --filter=@klicker-uzh/backend-docker
  prepare_database
  pnpm --filter @klicker-uzh/graphql exec tsx src/scripts/setupLocalBlobStorage.ts
  for app in response-api hatchet-worker-general hatchet-worker-response-processor; do
    [ -e "$ROOT/apps/$app/.env" ] || : >"$ROOT/apps/$app/.env"
  done

  log "Starting apps for profile $DEVROUTER_PROFILE."
  # shellcheck disable=SC2086
  setsid nohup pnpm exec turbo run dev --env-mode=loose $filters --concurrency 30 \
    >"$STATE_DIR/apps.log" 2>&1 </dev/null &
  echo $! >"$STATE_DIR/apps.pid"
  deadline=$((SECONDS + 300))
  # shellcheck disable=SC2086
  wait_for_apps $readiness
  log 'Ready. Lecturer login: lecturer / abcd. Student login: testuser1 / abcdabcd.'
  log 'Run "bash util/cloud-dev.sh stop" before a full build or a push: the build needs most of the 16 GB of memory.'
}

[ "${CLAUDE_CODE_REMOTE:-}" = true ] ||
  die 'This command is for cloud sessions only. On other machines use "devrouter ensure .".'
cd "$ROOT"
mkdir -p "$STATE_DIR"

case "${1:-}" in
  start) start "${2:-}" ;;
  stop) stop_apps ;;
  exec)
    shift
    [ "${1:-}" != -- ] || shift
    [ "$#" -gt 0 ] || die 'exec needs a command.'
    load_env
    exec "$@"
    ;;
  *)
    usage
    [ "${1:-}" = --help ] || exit 2
    ;;
esac
