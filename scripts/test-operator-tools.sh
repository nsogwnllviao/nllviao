#!/usr/bin/env bash
# Offline tests for the operator tooling commands (issue #173).
#
# The slim `api` runtime image has neither ts-node nor scripts/, so admin and
# DLQ commands must run in the one-shot `ops` Compose service (the `tools`
# stage) instead of `exec`-ing into the running API container. No Docker daemon
# is needed: `make -n` only prints the recipes, and the Compose/Dockerfile
# assertions are plain text checks.
#
# Usage: bash scripts/test-operator-tools.sh
set -euo pipefail

script_dir="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
repo_root="$(CDPATH= cd -- "$script_dir/.." && pwd)"

tests_run=0
tests_failed=0

check() {
  local desc="$1"
  shift
  tests_run=$((tests_run + 1))
  if "$@"; then
    printf 'ok   %s\n' "$desc"
  else
    printf 'FAIL %s\n' "$desc" >&2
    tests_failed=$((tests_failed + 1))
  fi
}

assert_contains() {
  [[ "$1" == *"$2"* ]] || {
    printf '  expected to contain: %s\n  actual: %s\n' "$2" "$1" >&2
    return 1
  }
}

assert_not_contains() {
  [[ "$1" != *"$2"* ]] || {
    printf '  expected NOT to contain: %s\n  actual: %s\n' "$2" "$1" >&2
    return 1
  }
}

# `make -n` prints every recipe without executing it, so no infra/.env, Docker
# daemon or running stack is required here.
make_dry_run() {
  make -C "$repo_root" -n "$@" 2>&1
}

# Extract a top-level Compose service block (2-space keys inside `services:`).
service_block() {
  awk -v svc="$1" '
    $0 == "  " svc ":" { inside = 1; next }
    inside && (/^[^ ]/ || /^  [A-Za-z0-9_-]+:/) { inside = 0 }
    inside { print }
  ' "$repo_root/infra/compose.yml"
}

# --- Makefile routes every operator command through the tools service ------
for target in admin-grant admin-revoke admin-list dlq-requeue; do
  output="$(make_dry_run "$target" EMAIL=x)"
  check "$target runs in the one-shot ops tools service" \
    assert_contains "$output" "--profile tools run --rm -T ops"
  check "$target never execs into the api runtime container" \
    assert_not_contains "$output" "exec -T api"
done

dlq_apply="$(make_dry_run dlq-requeue ARGS='--apply --limit=5')"
check "dlq-requeue forwards ARGS to the script" \
  assert_contains "$dlq_apply" "dlq:requeue -- --apply --limit=5"

# --- Compose: ops is a tools-profile service on the tools stage ------------
ops_block="$(service_block ops)"
check "ops service exists in infra/compose.yml" \
  test -n "$ops_block"
check "ops service builds the tools stage" \
  assert_contains "$ops_block" "target: tools"
check "ops service is opt-in through the tools profile" \
  assert_contains "$ops_block" 'profiles: ["tools"]'
check "ops service gets the database URL for PrismaClient" \
  assert_contains "$ops_block" "DATABASE_URL:"
check "ops service gets the Redis URL for DLQ replay" \
  assert_contains "$ops_block" "REDIS_URL:"
check "ops service gets the contracts directory for result validation" \
  assert_contains "$ops_block" "CONTRACTS_DIR: /app/contracts/v1"

api_block="$(service_block api)"
check "api service stays on the slim runtime stage (never tools)" \
  assert_not_contains "$api_block" "target: tools"

# --- Dockerfile: the runtime stage ships no scripts/ or src/ ---------------
runner_stage="$(awk '/^FROM .* AS runner$/{ inside = 1; next } inside' \
  "$repo_root/infra/docker/api.Dockerfile")"
check "runner stage exists" test -n "$runner_stage"
check "runner stage does not copy scripts/" \
  assert_not_contains "$runner_stage" "scripts"
check "runner stage does not copy src/" \
  assert_not_contains "$runner_stage" "/app/apps/api/src"
check "runner is the last stage (plain build stays slim)" \
  assert_contains "$(awk '/^FROM /{ stage = $0 } END { print stage }' \
    "$repo_root/infra/docker/api.Dockerfile")" "AS runner"

printf '\n%d checks, %d failed\n' "$tests_run" "$tests_failed"
[[ "$tests_failed" -eq 0 ]]
