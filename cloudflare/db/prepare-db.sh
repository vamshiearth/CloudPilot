#!/usr/bin/env bash
# Creates this app's own schema and login in the shared Supabase project.
# Safe to run again. It never drops or empties anything.
#
#   ADMIN_DATABASE_URL  Supabase session pooler address (port 5432), with the password
#   APP_DB_PASSWORD     password for the app's own login. Leave empty to keep the current one.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
: "${ADMIN_DATABASE_URL:?Set ADMIN_DATABASE_URL}"
source "$here/names.env"

psql "$ADMIN_DATABASE_URL" -X -q -v ON_ERROR_STOP=1 \
  -v app_role="$APP_DB_ROLE" -v app_schema="$APP_DB_SCHEMA" <<'SQL'
\getenv app_password APP_DB_PASSWORD
\if :{?app_password}
\else
  \set app_password ''
\endif

SELECT format('CREATE ROLE %I LOGIN', :'app_role')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_role') \gexec

SELECT format('ALTER ROLE %I PASSWORD %L', :'app_role', :'app_password')
WHERE :'app_password' <> '' \gexec

-- Lets the admin login create things on the app's behalf
SELECT format('GRANT %I TO %I', :'app_role', current_user)
WHERE NOT pg_has_role(current_user, :'app_role', 'USAGE') \gexec

CREATE SCHEMA IF NOT EXISTS :"app_schema" AUTHORIZATION :"app_role";
ALTER ROLE :"app_role" SET search_path = :"app_schema";
SQL

echo "Schema $APP_DB_SCHEMA and login $APP_DB_ROLE are ready."
