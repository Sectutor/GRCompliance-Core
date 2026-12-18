#!/usr/bin/env bash
# Start GRCompliance Core in GitHub Codespaces or a local Dev Container.
#
# Checked against docker-compose.yml, install.sh, docker/entrypoint.sh,
# docker/bootstrap.ts, server_entry.ts, and packages/core/src/server/spaCors.ts:
# - Secrets match the ones install.sh writes with openssl rand -hex.
# - The app is healthy when http://127.0.0.1:3001/health returns HTTP 200.
# - spaCors allows the APP_URL origin on credentialed /api calls.
#   docker-compose.yml passes APP_URL into the app and does not pass CORS_ORIGIN.
#   The Codespaces proxy terminates TLS, so the browser origin is that https
#   address. Setting APP_URL is what lets sign-in through. CORS_ORIGIN is not
#   required.
# - AUTH_MODE=local seeds ADMIN_EMAIL, ADMIN_PASSWORD, and the Latore LTD
#   demo workspace on first boot. Signup creates accounts only from an
#   administrator, so this login is how you get in.
# - Only db, redis, and app start, from the published images. updater and
#   the optional ollama profile stay stopped. The script does not build.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
LOG="${GRC_DEVCONTAINER_LOG:-/tmp/grc-devcontainer-start.log}"
LOCK="${GRC_DEVCONTAINER_LOCK:-/tmp/grc-devcontainer-start.lock}"
PIDFILE="${GRC_DEVCONTAINER_PID:-/tmp/grc-devcontainer-start.pid}"
HEALTH_RETRIES="${HEALTH_RETRIES:-90}"
APP_PORT_VALUE="3001"
FRESH=0
SECRET_VALUES=()
APP_STATUS="missing"
APP_RESTARTS=0
APP_POLICY=""
APP_WATCH_BASELINE=""
APP_WATCH_EXITED=0
APP_WATCH_RESTARTING=0
APP_WATCH_REASON=""

log() {
  printf '%s\n' "$*" | tee -a "${LOG}"
}

die() {
  printf '%s\n' "$*" | tee -a "${LOG}" >&2
  exit 1
}

require_tools() {
  local missing="" tool
  for tool in openssl curl docker flock; do
    if ! command -v "${tool}" >/dev/null 2>&1; then
      missing="${missing} ${tool}"
    fi
  done
  if [[ -n "${missing}" ]]; then
    die "Missing required commands:${missing}"
  fi
  if ! [[ "${HEALTH_RETRIES}" =~ ^[1-9][0-9]*$ ]]; then
    die "HEALTH_RETRIES must be a positive integer (got: ${HEALTH_RETRIES})."
  fi
}

wait_for_docker() {
  local attempt
  for ((attempt = 1; attempt <= 30; attempt++)); do
    if docker info >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
      return 0
    fi
    if [[ "${attempt}" -eq 1 || $((attempt % 5)) -eq 0 ]]; then
      log "Waiting for Docker..."
    fi
    sleep 2
  done
  die "Docker is installed, but the daemon is not reachable. Start Docker and run this again."
}

in_codespaces() {
  [[ "${CODESPACES:-}" == "true" || -n "${CODESPACE_NAME:-}" ]]
}

resolve_app_url() {
  local name="${CODESPACE_NAME:-}"
  local domain="${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-}"
  local url host lower
  if in_codespaces; then
    if [[ -z "${name}" || -z "${domain}" ]]; then
      die "CODESPACE_NAME and GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN are required to build APP_URL."
    fi
    if [[ ! "${name}" =~ ^[A-Za-z0-9_-]+$ ]]; then
      die "CODESPACE_NAME contains unsupported characters."
    fi
    if [[ ! "${domain}" =~ ^[A-Za-z0-9.-]+$ ]]; then
      die "GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN contains unsupported characters."
    fi
    url="https://${name}-${APP_PORT_VALUE}.${domain}"
  else
    url="http://localhost:${APP_PORT_VALUE}"
  fi
  if [[ ! "${url}" =~ ^https?://[A-Za-z0-9._:-]+$ ]]; then
    die "APP_URL must be an absolute http(s) URL for this instance."
  fi
  host="${url#*://}"
  host="${host%%/*}"
  host="${host%%:*}"
  lower="$(printf '%s' "${host}" | tr '[:upper:]' '[:lower:]')"
  if [[ "${lower}" == "grcompliance.com" || "${lower}" == *.grcompliance.com ]]; then
    die "APP_URL must be this instance's own address."
  fi
  printf '%s\n' "${url}"
}

read_env_value() {
  local key="$1"
  local file="${2:-.env}"
  awk -F= -v wanted="${key}" '$1 == wanted { print substr($0, index($0, "=") + 1); exit }' "${file}"
}

env_mode() {
  local mode
  if stat -c '%a' .env >/dev/null 2>&1; then
    mode="$(stat -c '%a' .env)"
  else
    mode="$(stat -f '%OLp' .env)"
  fi
  printf '%s\n' "${mode}"
}

write_env_if_missing() {
  local postgres_password redis_password jwt_secret encryption_key admin_password
  local updater_secret app_url admin_email postgres_user postgres_db mode
  if [[ -f .env ]]; then
    log "Keeping the existing .env. Database credentials and the administrator login stay as they are."
    FRESH=0
    return 0
  fi
  postgres_password="$(openssl rand -hex 24)"
  redis_password="$(openssl rand -hex 24)"
  jwt_secret="$(openssl rand -hex 32)"
  encryption_key="$(openssl rand -hex 32)"
  admin_password="$(openssl rand -hex 18)"
  updater_secret="$(openssl rand -hex 32)"
  app_url="$(resolve_app_url)"
  admin_email="${ADMIN_EMAIL:-admin@grcompliance.local}"
  postgres_user="${POSTGRES_USER:-grc}"
  postgres_db="${POSTGRES_DB:-grcompliance}"
  umask 077
  cat > .env <<EOF
POSTGRES_USER=${postgres_user}
POSTGRES_PASSWORD=${postgres_password}
POSTGRES_DB=${postgres_db}
DATABASE_URL=postgres://${postgres_user}:${postgres_password}@db:5432/${postgres_db}?sslmode=disable
REDIS_PASSWORD=${redis_password}
JWT_SECRET=${jwt_secret}
ENCRYPTION_KEY=${encryption_key}
ADMIN_EMAIL=${admin_email}
ADMIN_PASSWORD=${admin_password}
APP_URL=${app_url}
APP_PORT=${APP_PORT_VALUE}
GRC_VERSION=${GRC_VERSION:-latest}
GRC_UPDATER_VERSION=${GRC_UPDATER_VERSION:-1}
GRC_AIRGAP=0
UPDATER_SECRET=${updater_secret}
AUTH_MODE=local
EOF
  chmod 600 .env
  mode="$(env_mode)"
  if [[ "${mode}" != "600" ]]; then
    die "Refusing to continue: .env mode is ${mode}, expected 600."
  fi
  FRESH=1
  log "Created .env with mode 600."
}

ensure_release_env() {
  mkdir -p updater-state
  if [[ ! -f updater-state/release.env ]]; then
    umask 077
    printf '%s\n' "# Image pin written by the updater. This file holds no secrets." > updater-state/release.env
    chmod 600 updater-state/release.env
  fi
}

published_app_image() {
  local image version
  image="$(read_env_value GRC_IMAGE)"
  if [[ -n "${image}" ]]; then
    printf '%s\n' "${image}"
    return 0
  fi
  version="$(read_env_value GRC_VERSION)"
  version="${version:-latest}"
  printf 'ghcr.io/sectutor/grcompliance-core:%s\n' "${version}"
}

image_present() {
  local name
  for name in "$@"; do
    if docker image inspect "${name}" >/dev/null 2>&1; then
      return 0
    fi
  done
  return 1
}

start_stack() {
  local app_image
  app_image="$(published_app_image)"
  if image_present "${app_image}" \
    && image_present "docker.io/pgvector/pgvector:pg16" "pgvector/pgvector:pg16" \
    && image_present "docker.io/library/redis:7-alpine" "redis:7-alpine"; then
    log "Published images are already present. Skipping the pull."
  else
    log "Pulling the published db, redis, and app images."
    if ! docker compose pull db redis app; then
      log "Could not refresh the published images. Trying images already present on this machine."
    fi
  fi
  log "Starting db, redis, and app. The updater and the optional model service stay stopped."
  if ! docker compose up -d --no-build db redis app; then
    die "The published images did not start. This setup does not build the app from source."
  fi
}

replace_literal() {
  local text="$1" search="$2" repl="$3" out="" remain
  remain="${text}"
  if [[ -z "${search}" || "${search}" == "${repl}" ]]; then
    printf '%s' "${text}"
    return 0
  fi
  while [[ "${remain}" == *"${search}"* ]]; do
    out+="${remain%%"${search}"*}${repl}"
    remain="${remain#*"${search}"}"
  done
  printf '%s%s' "${out}" "${remain}"
}

redact_line() {
  local line="$1" secret
  if ((${#SECRET_VALUES[@]})); then
    for secret in "${SECRET_VALUES[@]}"; do
      line="$(replace_literal "${line}" "${secret}" "***")"
    done
  fi
  printf '%s\n' "${line}"
}

load_secret_values() {
  local line key value
  SECRET_VALUES=()
  [[ -f .env ]] || return 0
  while IFS= read -r line || [[ -n "${line}" ]]; do
    line="${line%%$'\r'}"
    [[ -z "${line}" || "${line}" == \#* || "${line}" != *"="* ]] && continue
    key="${line%%=*}"
    value="${line#*=}"
    case "${key}" in
      *PASSWORD*|*SECRET*|*TOKEN*|*KEY*|DATABASE_URL) ;;
      *) continue ;;
    esac
    [[ ${#value} -ge 8 ]] || continue
    SECRET_VALUES+=("${value}")
  done < .env
}

redacted_app_logs() {
  local raw line
  raw="$(docker compose logs --tail 40 app 2>&1 || true)"
  load_secret_values
  if [[ -z "${raw//[[:space:]]/}" ]]; then
    printf '%s\n' "(no app log lines)"
    return 0
  fi
  while IFS= read -r line || [[ -n "${line}" ]]; do
    redact_line "${line}"
  done <<< "${raw}"
}

app_container_id() {
  docker compose ps -q app 2>/dev/null | head -n 1 || true
}

read_app_runtime() {
  local id raw rest
  APP_STATUS="missing"
  APP_RESTARTS=0
  APP_POLICY=""
  id="$(app_container_id)"
  [[ -n "${id}" ]] || return 0
  raw="$(docker inspect --format '{{.State.Status}}|{{.RestartCount}}|{{.HostConfig.RestartPolicy.Name}}' "${id}" 2>/dev/null || true)"
  [[ -n "${raw}" ]] || return 0
  APP_STATUS="${raw%%|*}"
  rest="${raw#*|}"
  APP_RESTARTS="${rest%%|*}"
  rest="${rest#*|}"
  APP_POLICY="${rest%%|*}"
}

app_watch_reset() {
  APP_WATCH_BASELINE=""
  APP_WATCH_EXITED=0
  APP_WATCH_RESTARTING=0
  APP_WATCH_REASON=""
}

app_watch_observe() {
  local restarts="${APP_RESTARTS:-0}" delta
  APP_WATCH_REASON=""
  [[ "${restarts}" =~ ^[0-9]+$ ]] || restarts=0
  if [[ -z "${APP_WATCH_BASELINE}" ]]; then
    APP_WATCH_BASELINE="${restarts}"
  fi
  delta=$((restarts - APP_WATCH_BASELINE))
  ((delta < 0)) && delta=0
  case "${APP_STATUS}" in
    restarting)
      APP_WATCH_RESTARTING=$((APP_WATCH_RESTARTING + 1))
      APP_WATCH_EXITED=0
      ;;
    exited|dead)
      APP_WATCH_EXITED=$((APP_WATCH_EXITED + 1))
      APP_WATCH_RESTARTING=0
      ;;
    *)
      APP_WATCH_RESTARTING=0
      APP_WATCH_EXITED=0
      ;;
  esac
  if ((delta >= 3)) || ((APP_WATCH_RESTARTING >= 2)); then
    APP_WATCH_REASON="crash-loop"
  elif [[ "${APP_STATUS}" == "dead" ]] || { [[ "${APP_STATUS}" == "exited" ]] && [[ "${APP_POLICY}" == "no" ]]; } || ((APP_WATCH_EXITED >= 2)); then
    APP_WATCH_REASON="exited"
  fi
}

report_health_failure() {
  local logs
  logs="$(redacted_app_logs)"
  log "GRCompliance did not become healthy (${1})."
  if [[ "$1" == "crash-loop" ]]; then
    log "The app container is crash-looping."
  elif [[ "$1" == "exited" ]]; then
    log "The app container has exited."
  else
    log "GRCompliance did not return HTTP 200 from /health after ${HEALTH_RETRIES} attempts."
  fi
  log "Last app log lines (secrets redacted):"
  printf '%s\n' "${logs}" | tee -a "${LOG}"
  log "The administrator password is in .env (mode 600). It was not printed because the app did not become healthy."
  log "Next steps, from ${ROOT}:"
  log "  docker compose ps -a"
  log "  docker compose logs --tail 100 app"
  exit 1
}

wait_for_health() {
  local attempt code port
  port="$(read_env_value APP_PORT)"
  port="${port:-${APP_PORT_VALUE}}"
  if ! [[ "${port}" =~ ^[0-9]+$ ]]; then
    die "APP_PORT in .env must be a number (got: ${port})."
  fi
  app_watch_reset
  log "Waiting for HTTP 200 from http://127.0.0.1:${port}/health (${HEALTH_RETRIES} attempts)..."
  for ((attempt = 1; attempt <= HEALTH_RETRIES; attempt++)); do
    code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 5 "http://127.0.0.1:${port}/health" 2>/dev/null || true)"
    if [[ "${code}" == "200" ]]; then
      return 0
    fi
    read_app_runtime
    app_watch_observe
    if [[ -n "${APP_WATCH_REASON}" ]]; then
      report_health_failure "${APP_WATCH_REASON}"
    fi
    if [[ "${attempt}" -eq 1 || $((attempt % 3)) -eq 0 ]]; then
      log "Still waiting for HTTP 200 (attempt ${attempt}/${HEALTH_RETRIES}; ${APP_STATUS:-missing})."
    fi
    if [[ "${attempt}" -lt "${HEALTH_RETRIES}" ]]; then
      sleep 5
    fi
  done
  report_health_failure "timeout"
}

print_banner() {
  local app_url email password
  app_url="$(read_env_value APP_URL)"
  email="$(read_env_value ADMIN_EMAIL)"
  password="$(read_env_value ADMIN_PASSWORD)"
  if [[ -z "${app_url}" || -z "${email}" || -z "${password}" ]]; then
    die "APP_URL, ADMIN_EMAIL, and ADMIN_PASSWORD must be set in .env."
  fi
  log ""
  log "GRCompliance Core is up."
  log ""
  log "  App:      ${app_url}"
  log "  Email:    ${email}"
  log "  Password: ${password}"
  log ""
  log "Sign in with that administrator. Further accounts are created by an administrator."
  if [[ "${FRESH}" -eq 1 ]]; then
    log "The first start loads the Latore LTD demo workspace."
  else
    log "This start kept the existing .env, so the same administrator login still works."
  fi
  if in_codespaces; then
    log "Port ${APP_PORT_VALUE} stays private to your GitHub account."
  fi
}

run_stack() {
  cd "${ROOT}"
  require_tools
  wait_for_docker
  if [[ ! -f docker-compose.yml ]]; then
    die "docker-compose.yml is missing from ${ROOT}."
  fi
  write_env_if_missing
  ensure_release_env
  start_stack
  wait_for_health
  print_banner
}

follow_running_start() {
  local pid="" attempt
  printf '%s\n' "GRCompliance Core is already starting. Following that output."
  printf '%s\n' "The administrator login is printed when /health returns HTTP 200."
  for ((attempt = 1; attempt <= 100; attempt++)); do
    if [[ -f "${PIDFILE}" ]]; then
      pid="$(cat "${PIDFILE}")"
      if [[ -n "${pid}" ]] && kill -0 "${pid}" 2>/dev/null; then
        break
      fi
    fi
    pid=""
    sleep 0.1
  done
  if [[ -n "${pid}" ]] && [[ -f "${LOG}" ]]; then
    tail --pid="${pid}" -n +1 -F "${LOG}" || true
  fi
  if [[ -f "${LOG}" ]]; then
    printf '\n%s\n' "-----"
    tail -n 20 "${LOG}"
  fi
}

main() {
  local fd_lock
  umask 077
  if ! command -v flock >/dev/null 2>&1; then
    die "Missing required command: flock"
  fi
  exec {fd_lock}>"${LOCK}"
  if ! flock -n "${fd_lock}"; then
    follow_running_start
    exit 0
  fi
  : > "${LOG}"
  chmod 600 "${LOG}"
  printf '%s\n' "$$" > "${PIDFILE}"
  chmod 600 "${PIDFILE}"
  run_stack
}

if [[ "${GRC_DEVCONTAINER_LIB:-0}" != "1" ]]; then
  main "$@"
fi
