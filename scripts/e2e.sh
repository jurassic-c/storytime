#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

COMPOSE=(docker compose -f docker-compose.yml)

SUBCMD="${1:-}"
shift || true

usage() {
  echo "Usage: ./scripts/e2e.sh run [playwright args...]" >&2
}

wait_for_http_ok() {
  local url="$1"
  local max_attempts="${2:-360}"
  local attempt=1

  while [ "$attempt" -le "$max_attempts" ]; do
    if curl -sf -o /dev/null "$url"; then
      return 0
    fi
    sleep 0.25
    attempt=$((attempt + 1))
  done

  echo "Timed out waiting for ${url}" >&2
  return 1
}

images_present() {
  local project="${COMPOSE_PROJECT_NAME:-$(basename "$ROOT_DIR")}"
  docker image inspect "${project}-api" >/dev/null 2>&1 \
    && docker image inspect "${project}-editor" >/dev/null 2>&1 \
    && docker image inspect "${project}-e2e" >/dev/null 2>&1
}

# Fingerprint linked vendor packages so we can invalidate stale Vite prebundles once
# at E2E start (not on every run — wiping .vite while Vite stays up causes 504s).
editor_vite_vendor_sources_stamp() {
  {
    find "$ROOT_DIR/schema/src" -type f -name '*.ts' -print0
    find "$ROOT_DIR/play-runtime/src" -type f \( -name '*.ts' -o -name '*.tsx' \) -print0
  } \
    | sort -z \
    | xargs -0 sha256sum \
    | sha256sum \
    | awk '{print $1}'
}

editor_vite_vendor_stamp_path() {
  echo "/app/node_modules/.vite/.storytime-vendor-sources-stamp"
}

read_editor_vite_vendor_stamp() {
  local stamp_path
  stamp_path="$(editor_vite_vendor_stamp_path)"
  "${COMPOSE[@]}" exec -T editor sh -c "cat '${stamp_path}' 2>/dev/null" || true
}

write_editor_vite_vendor_stamp() {
  local stamp="$1"
  local stamp_path
  stamp_path="$(editor_vite_vendor_stamp_path)"
  "${COMPOSE[@]}" exec -T editor sh -c "mkdir -p /app/node_modules/.vite && printf '%s' '${stamp}' > '${stamp_path}'"
}

warm_editor_vite_deps() {
  local base="http://127.0.0.1:${NGINX_PORT}"
  wait_for_http_ok "${base}/"
  wait_for_http_ok "${base}/node_modules/.vite/deps/react.js"
  wait_for_http_ok "${base}/node_modules/.vite/deps/@storytime_schema.js"
  wait_for_http_ok "${base}/node_modules/.vite/deps/@storytime_play-runtime.js"
}

refresh_editor_vite_vendor_deps() {
  echo "Refreshing editor Vite prebundle after vendor package source change…" >&2
  "${COMPOSE[@]}" exec -T editor rm -rf /app/node_modules/.vite
  "${COMPOSE[@]}" restart editor nginx
  wait_for_http_ok "http://127.0.0.1:${NGINX_PORT}/api/"
  warm_editor_vite_deps
  write_editor_vite_vendor_stamp "$(editor_vite_vendor_sources_stamp)"
}

ensure_editor_vendor_vite_deps() {
  local current stored
  current="$(editor_vite_vendor_sources_stamp)"
  stored="$(read_editor_vite_vendor_stamp)"
  if [ "$current" = "$stored" ] && [ -n "$stored" ]; then
    return 0
  fi
  refresh_editor_vite_vendor_deps
}

start_stack() {
  local recreate_api=false
  if [ "${SESSION_TTL_SECONDS}" = "3" ]; then
    recreate_api=true
  fi
  local extra_up_flags=()
  if [ "$recreate_api" = true ]; then
    extra_up_flags=(--force-recreate)
  fi
  if images_present; then
    "${COMPOSE[@]}" up -d "${extra_up_flags[@]}" postgres minio api editor nginx
  else
    "${COMPOSE[@]}" up --build -d "${extra_up_flags[@]}" postgres minio api editor nginx
  fi
  wait_for_http_ok "http://127.0.0.1:${NGINX_PORT}/api/"
  wait_for_http_ok "http://127.0.0.1:${NGINX_PORT}/"
  ensure_editor_vendor_vite_deps
}

run_playwright() {
  if docker image inspect storytime-e2e >/dev/null 2>&1; then
    "${COMPOSE[@]}" --profile e2e run --rm \
      -e SESSION_TTL_SECONDS="${SESSION_TTL_SECONDS}" \
      e2e pnpm exec playwright test "$@"
  else
    "${COMPOSE[@]}" --profile e2e run --build --rm \
      -e SESSION_TTL_SECONDS="${SESSION_TTL_SECONDS}" \
      e2e pnpm exec playwright test "$@"
  fi
}

main_suite_specs() {
  local nullglob_was_set=0
  if shopt -q nullglob; then
    nullglob_was_set=1
  fi
  shopt -s nullglob
  local spec base specs=()
  for spec in e2e/*.spec.ts; do
    base="$(basename "$spec")"
    if [ "$base" = "session-expired.spec.ts" ]; then
      continue
    fi
    specs+=("$base")
  done
  if [ "$nullglob_was_set" -eq 0 ]; then
    shopt -u nullglob
  fi
  if [ "${#specs[@]}" -eq 0 ]; then
    echo "No Playwright specs found under e2e/*.spec.ts" >&2
    return 1
  fi
  printf '%s\n' "${specs[@]}"
}

case "$SUBCMD" in
  run)
    NGINX_PORT="${NGINX_PORT:-8080}"
    if [ -f .env ]; then
      # shellcheck disable=SC1091
      set -a
      # shellcheck source=/dev/null
      . ./.env
      set +a
      NGINX_PORT="${NGINX_PORT:-8080}"
    fi
    DEFAULT_SESSION_TTL="${SESSION_TTL_SECONDS:-604800}"
    use_short_session=false
    full_suite_two_pass=false
    if [ "$#" -eq 0 ]; then
      full_suite_two_pass=true
    elif printf '%s\n' "$@" | grep -q 'session-expired'; then
      use_short_session=true
    fi

    if [ "$full_suite_two_pass" = true ]; then
      SESSION_TTL_SECONDS="${DEFAULT_SESSION_TTL}"
      export SESSION_TTL_SECONDS
      start_stack
      mapfile -t main_specs < <(main_suite_specs)
      run_playwright "${main_specs[@]}"

      SESSION_TTL_SECONDS=3
      export SESSION_COOKIE_MAX_AGE_SECONDS=604800
      export SESSION_TTL_SECONDS
      start_stack
      run_playwright session-expired.spec.ts

      # Restore default TTL so a subsequent `docker compose up` / manual browse
      # is not left on the 3s session-expired E2E setting (save PUT → 401).
      SESSION_TTL_SECONDS="${DEFAULT_SESSION_TTL}"
      export SESSION_TTL_SECONDS
      start_stack
    else
      if [ "$use_short_session" = true ]; then
        SESSION_TTL_SECONDS=3
        export SESSION_COOKIE_MAX_AGE_SECONDS=604800
      else
        SESSION_TTL_SECONDS="${DEFAULT_SESSION_TTL}"
      fi
      export SESSION_TTL_SECONDS
      start_stack
      run_playwright "$@"

      if [ "$use_short_session" = true ]; then
        SESSION_TTL_SECONDS="${DEFAULT_SESSION_TTL}"
        export SESSION_TTL_SECONDS
        start_stack
      fi
    fi
    ;;
  *)
    usage
    exit 1
    ;;
esac
