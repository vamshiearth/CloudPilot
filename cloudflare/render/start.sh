#!/usr/bin/env bash
# Prepares this app's own corner of the shared Supabase database, then starts the app.
#
#   SUPABASE_DB_URL  Supabase -> Connect -> Session pooler, with the password filled in
set -euo pipefail

stop() { echo "CANNOT START: $1" >&2; exit 1; }

url="${SUPABASE_DB_URL:-}"
[ -n "$url" ] || stop 'SUPABASE_DB_URL is not set.'
[[ "$url" != *YOUR-PASSWORD* ]] || stop 'SUPABASE_DB_URL still says [YOUR-PASSWORD]. Put the real password there, without the brackets.'
[[ "$url" =~ ^[[:space:]]*postgres(ql)?://([^:]+):(.+)@([^@/:]+):([0-9]+)/([A-Za-z0-9_]+) ]] \
  || stop 'SUPABASE_DB_URL is not a complete address. Copy it again from Supabase.'
admin="${BASH_REMATCH[2]}" password="${BASH_REMATCH[3]}" host="${BASH_REMATCH[4]}" port="${BASH_REMATCH[5]}" name="${BASH_REMATCH[6]}"
# Some people keep the brackets around the password
[[ "$password" != \[*\] ]] || password="${password:1:-1}"
[[ "$host" != db.*.supabase.co ]] || stop 'Render cannot reach that address. Choose Session pooler in Supabase, not Direct connection.'
[ "$port" != 6543 ] || stop 'That is the Transaction pooler. Choose Session pooler in Supabase.'

db="$(cd "$(dirname "$0")/../db" && pwd)"
source "$db/names.env"
ssl="${DB_SSLMODE:-require}"
# The pooler finds the project by the end of the login name: postgres.PROJECT
login="$APP_DB_ROLE"
[[ "$admin" != *.* ]] || login="$login.${admin#*.}"
# Made from the main password, so it is the same on every start and nobody has to store it
app_password="$(printf '%s:%s' "$APP_DB_ROLE" "$password" | sha256sum | cut -c1-64)"

export PGCONNECT_TIMEOUT=20
app_can_sign_in() {
  PGPASSWORD="$app_password" psql "host=$host port=$port dbname=$name user=$login sslmode=$ssl" -X -q -c 'SELECT 1' > /dev/null 2>&1
}
as_admin() {
  PGPASSWORD="$password" ADMIN_DATABASE_URL="host=$host port=$port dbname=$name user=$admin sslmode=$ssl" "$@"
}

if ! app_can_sign_in; then
  as_admin env APP_DB_PASSWORD="$app_password" "$db/prepare-db.sh" || stop 'Supabase did not accept SUPABASE_DB_URL. Check the password.'
  for _ in 1 2 3 4 5 6; do app_can_sign_in && break; sleep 5; done
  app_can_sign_in || stop 'The new database login does not work yet. Deploy again in a few minutes.'
fi

# The app itself never sees the main password
unset SUPABASE_DB_URL PGPASSWORD DEMO_PASSWORD url password

# Redis only holds a cache and rate limits, and there is one instance, so it can live next to Core
redis-server --daemonize yes --bind 127.0.0.1 --save '' --appendonly no --maxmemory 24mb --maxmemory-policy volatile-lru

export SERVER_PORT="${PORT:-8081}"
export SPRING_DATASOURCE_URL="jdbc:postgresql://$host:$port/$name?sslmode=$ssl"
export SPRING_DATASOURCE_USERNAME="$login" SPRING_DATASOURCE_PASSWORD="$app_password"
exec java -Xmx180m -Xss512k -XX:+UseSerialGC -XX:TieredStopAtLevel=1 \
  -Dspring.jpa.properties.hibernate.default_schema="$APP_DB_SCHEMA" \
  -XX:SharedArchiveFile=app.jsa -jar app.jar
