#!/usr/bin/env bash
# Integration suite of the purchase ledger. Run inside WSL (Docker in WSL):
#
#   tests/php/integration/run.sh
#
# Starts mariadb:11 as container scmcc-guard-ledger-db on its own network (scmcc-guard-ledger-net),
# runs the PHPUnit `integration` suite in php:8.3-cli on that network (pdo_mysql is compiled in the run:
# the stock image has no MySQL driver), and removes container and network afterwards.
# It never touches the e2e stacks (scmcc-e2e, scmcc-guard).
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO="$(cd "$HERE/../../.." && pwd)"
DB_CONTAINER=scmcc-guard-ledger-db
NETWORK=scmcc-guard-ledger-net
DB_NAME=ledger
DB_USER=ledger
DB_PASSWORD=ledger-test-only

cleanup() {
    docker rm -f "$DB_CONTAINER" >/dev/null 2>&1 || true
    docker network rm "$NETWORK" >/dev/null 2>&1 || true
}
trap cleanup EXIT
cleanup

docker network create "$NETWORK" >/dev/null
docker run -d --name "$DB_CONTAINER" --network "$NETWORK" \
    -e MARIADB_ROOT_PASSWORD=root -e MARIADB_DATABASE="$DB_NAME" \
    -e MARIADB_USER="$DB_USER" -e MARIADB_PASSWORD="$DB_PASSWORD" \
    --health-cmd 'healthcheck.sh --connect --innodb_initialized' --health-interval 3s --health-retries 40 \
    mariadb:11 >/dev/null

echo "Waiting for $DB_CONTAINER ..."
for _ in $(seq 1 60); do
    [ "$(docker inspect -f '{{.State.Health.Status}}' "$DB_CONTAINER")" = healthy ] && break
    sleep 2
done
[ "$(docker inspect -f '{{.State.Health.Status}}' "$DB_CONTAINER")" = healthy ] || { docker logs "$DB_CONTAINER" >&2; exit 1; }
echo "$DB_CONTAINER is healthy."

docker run --rm --network "$NETWORK" \
    -e SCM_LEDGER_DB_HOST="$DB_CONTAINER" -e SCM_LEDGER_DB_NAME="$DB_NAME" \
    -e SCM_LEDGER_DB_USER="$DB_USER" -e SCM_LEDGER_DB_PASSWORD="$DB_PASSWORD" \
    -v "$REPO:/work:ro" -w /work/tests/php \
    php:8.3-cli sh -c 'docker-php-ext-install pdo_mysql >/dev/null 2>&1 && php vendor/bin/phpunit --do-not-cache-result --testsuite integration "$@"' sh "$@"
