#!/usr/bin/env bash
# Prepares the database, deploys the Worker and its container, and waits until the site answers.
# Run by .github/workflows/cloudflare.yml, which builds the website and the base image first.
#
#   CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID
#   SUPABASE_DB_URL   the Session pooler address from Supabase, with the password filled in
set -euo pipefail

cd "$(dirname "$0")"
source db/names.env

stop() { echo "::error::$1"; exit 1; }

# ---------- Supabase ----------
read -r db_host project_ref < <(python3 - <<'PY'
import os, sys
from urllib.parse import urlsplit
try:
    url = urlsplit(os.environ["SUPABASE_DB_URL"].strip())
    user, host, port = url.username or "", url.hostname or "", url.port
except ValueError:
    sys.exit("::error::SUPABASE_DB_URL is not a valid address. If the password has special characters, reset it to one with only letters and digits.")
if not host.endswith(".pooler.supabase.com") or port != 5432 or "." not in user:
    sys.exit("::error::SUPABASE_DB_URL must be the Session pooler address: postgresql://postgres.PROJECT:PASSWORD@....pooler.supabase.com:5432/postgres")
print(host, user.split(".", 1)[1])
PY
) || stop 'Could not read SUPABASE_DB_URL. See the message above.'
export ADMIN_DATABASE_URL="$SUPABASE_DB_URL"

# ---------- Cloudflare ----------
cloudflare() {
  curl -sS --max-time 60 -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID$1"
}

reply="$(cloudflare /workers/subdomain)"
subdomain="$(jq -r '.result.subdomain // empty' <<< "$reply")"
[ -n "$subdomain" ] || stop "Cloudflare gave no workers.dev address: $(jq -c '.errors' <<< "$reply"). Check the token and account ID, and open Workers once in the dashboard."
address="https://$WORKER_NAME.$subdomain.workers.dev"

reply="$(cloudflare "/workers/scripts/$WORKER_NAME/secrets")"
if [ "$(jq -r .success <<< "$reply")" = true ]; then
  if jq -e 'any(.result[]; .name == "DB_PASSWORD")' <<< "$reply" > /dev/null; then
    first=false
  elif jq -e 'any(.result.bindings[]?; .name == "BACKEND_URL")' <<< "$(cloudflare "/workers/scripts/$WORKER_NAME/settings")" > /dev/null; then
    first=true # the free version, see wrangler.free.jsonc
  else
    stop "Your account already has another Worker called $WORKER_NAME. Choose a new name in wrangler.jsonc and db/names.env."
  fi
elif jq -e 'any(.errors[]; .code == 10007 or .code == 10222)' <<< "$reply" > /dev/null; then
  first=true
else
  stop "Cloudflare did not say whether $WORKER_NAME exists: $(jq -c '.errors' <<< "$reply")"
fi

# ---------- Secrets ----------
secrets="$(mktemp)"
trap 'rm -f "$secrets"' EXIT
echo '{}' > "$secrets"

# The app's own passwords are made here once, on the first deploy. Nobody has to see or copy them.
if [ "$first" = true ]; then
  APP_DB_PASSWORD="$(openssl rand -hex 24)"
  echo "::add-mask::$APP_DB_PASSWORD"
  export APP_DB_PASSWORD
  db/prepare-db.sh
  jq --arg db "$APP_DB_PASSWORD" --arg jwt "$(openssl rand -base64 48)" '. + {DB_PASSWORD: $db, JWT_SECRET: $jwt}' "$secrets" > "$secrets.new"
  mv "$secrets.new" "$secrets"
else
  db/prepare-db.sh
fi

# ---------- Deploy ----------
# Netlify's rule for page addresses. Cloudflare rejects it, and the Worker has its own setting for that.
rm -f ../frontend/dist/_redirects
npx wrangler deploy \
  --secrets-file "$secrets" \
  --var "PUBLIC_URL:$address" \
  --var "DB_HOST:$db_host" \
  --var "DB_USER:$APP_DB_ROLE.$project_ref"

echo "Waiting for $address. The first start on a new account can take several minutes."
for _ in $(seq 1 30); do
  if curl -fsS --max-time 240 "$address/api/health"; then
    echo
    live=true
    break
  fi
  sleep 15
done
[ "${live:-}" = true ] || stop "Deployed, but $address/api/health does not answer. Look at the Worker's logs in the Cloudflare dashboard."

./seed-demo.sh "$address"
echo "Live at $address"
[ -z "${GITHUB_STEP_SUMMARY:-}" ] || echo "### Live at $address" >> "$GITHUB_STEP_SUMMARY"
