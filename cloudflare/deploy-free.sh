#!/usr/bin/env bash
# Deploys the free version of the website: a Worker that serves it and passes API calls to Render.
# Run by the "Free sites" workflow in the CloudPilot repository, which builds the website first.
#
#   CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID
#   APP_WEBHOOK_SECRET   only PR Review Agent, once its own GitHub App exists
set -euo pipefail

cd "$(dirname "$0")"
source db/names.env

stop() { echo "::error::$1"; exit 1; }
cloudflare() {
  curl -sS --max-time 60 -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID$1"
}

reply="$(cloudflare /workers/subdomain)"
subdomain="$(jq -r '.result.subdomain // empty' <<< "$reply")"
[ -n "$subdomain" ] || stop "Cloudflare gave no workers.dev address: $(jq -c '.errors' <<< "$reply"). Check the token and account ID, and open Workers once in the dashboard."
address="https://$WORKER_NAME.$subdomain.workers.dev"

# Never replace a Worker that something else made.
# 10007: there is none. 10222: an empty one, left behind when a first deploy fails.
reply="$(cloudflare "/workers/scripts/$WORKER_NAME/settings")"
if [ "$(jq -r .success <<< "$reply")" = true ]; then
  jq -e 'any(.result.bindings[]?; .name == "BACKEND_URL")' <<< "$reply" > /dev/null \
    || stop "Your account already has another Worker called $WORKER_NAME. Choose a new name in wrangler.free.jsonc and db/names.env."
elif ! jq -e 'any(.errors[]; .code == 10007 or .code == 10222)' <<< "$reply" > /dev/null; then
  stop "Cloudflare did not say whether $WORKER_NAME exists: $(jq -c '.errors' <<< "$reply")"
fi

secrets="$(mktemp)"
trap 'rm -f "$secrets"' EXIT
jq -n '["APP_WEBHOOK_SECRET"] | map({key: ., value: (env[.] // "")}) | map(select(.value != "")) | from_entries' > "$secrets"
# Netlify's rule for page addresses. Cloudflare rejects it, and the Worker has its own setting for that.
rm -f ../frontend/dist/_redirects

npx wrangler deploy -c wrangler.free.jsonc --secrets-file "$secrets"

echo "Waiting for $address and the backend on Render. A sleeping backend can take a few minutes,"
echo "and so can the certificate of an address that is brand new."
give_up=$((SECONDS + 900))
while [ "$SECONDS" -lt "$give_up" ]; do
  if curl -fsS --max-time 200 "$address/api/health"; then
    echo
    live=true
    break
  fi
  sleep 15
done
[ "${live:-}" = true ] || stop "The site is at $address, but its backend does not answer. Look at $WORKER_NAME-free-api on Render."

[ ! -x seed-demo.sh ] || ./seed-demo.sh "$address"
echo "Live at $address"
[ -z "${GITHUB_STEP_SUMMARY:-}" ] || echo "### $WORKER_NAME is live at $address" >> "$GITHUB_STEP_SUMMARY"
