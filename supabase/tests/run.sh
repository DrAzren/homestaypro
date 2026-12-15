#!/usr/bin/env bash
# Applies the migration to a scratch PostgreSQL database and runs the RLS tests.
#   supabase/tests/run.sh postgres://postgres@localhost:5432/postgres
# The database named in the URL is only used to create/drop `homestaypro_test`.
set -euo pipefail
ADMIN_URL="${1:?usage: run.sh <postgres admin connection url>}"
HERE="$(cd "$(dirname "$0")" && pwd)"
TEST_URL="${ADMIN_URL%/*}/homestaypro_test"

psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -q -c "drop database if exists homestaypro_test" -c "create database homestaypro_test"
psql "$TEST_URL" -v ON_ERROR_STOP=1 -q -f "$HERE/00_supabase_stub.sql"
psql "$TEST_URL" -v ON_ERROR_STOP=1 -q -f "$HERE/../migrations/0001_init.sql"
psql "$TEST_URL" -v ON_ERROR_STOP=1 -f "$HERE/rls_test.sql" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  //'
