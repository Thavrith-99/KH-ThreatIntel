#!/bin/sh
# The passwords come from server/.env, which setup.py creates. They are never in git.
set -eu
: "${PUBLIC_DB_PASSWORD:?}" "${REVIEWER_DB_PASSWORD:?}"
psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
  -v public="$PUBLIC_DB_PASSWORD" -v reviewer="$REVIEWER_DB_PASSWORD" <<'SQL'
ALTER ROLE khti_public PASSWORD :'public';
ALTER ROLE khti_reviewer PASSWORD :'reviewer';
SQL
