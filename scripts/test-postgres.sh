#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
TEST_DB_PASSWORD=$(openssl rand -hex 32)
export TEST_DB_PASSWORD
export COMPOSE_IGNORE_ORPHANS=1
compose_tests() {
  docker compose -p ordex-bi --env-file /dev/null -f docker-compose.test.yml "$@"
}
if [ -n "$(compose_tests ps -q test-db)" ]; then
  echo 'Test database already in use' >&2
  exit 1
fi
trap 'compose_tests stop test-db' EXIT
compose_tests up -d --no-deps --wait --force-recreate test-db
compose_tests run --rm --no-deps -T test-api
