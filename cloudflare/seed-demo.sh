#!/usr/bin/env bash
# Creates the demo workspace that the landing page advertises. Does nothing if it is already there.
#   seed-demo.sh ADDRESS [ORIGIN]
set -euo pipefail

api="$1/api"
origin="${2:-$1}"
# Already public: the landing page shows this sign-in to every visitor
email='owner@cloudpilot.demo'
password='CloudPilot@2026'

call() { # call METHOD PATH [JSON]
  curl -sS --fail-with-body --max-time 60 -X "$1" "$api$2" \
    -H 'Content-Type: application/json' -H "Origin: $origin" \
    ${token:+-H "Authorization: Bearer $token"} ${3:+-d "$3"}
}

status="$(curl -sS --max-time 60 -o /tmp/register.json -w '%{http_code}' "$api/auth/register" \
  -H 'Content-Type: application/json' -H "Origin: $origin" \
  -d "$(jq -n --arg e "$email" --arg p "$password" \
    '{email:$e, password:$p, firstName:"Demo", lastName:"Owner", organizationName:"Demo Workspace"}')")"
case "$status" in
  201) echo 'Created the demo account' ;;
  409) echo 'The demo account is already there' ;;
  *) echo "Registering the demo account answered $status:"; cat /tmp/register.json; exit 1 ;;
esac

token="$(call POST /auth/login "$(jq -n --arg e "$email" --arg p "$password" '{email:$e, password:$p}')" | jq -er .token)"

if [ "$(call GET /projects | jq 'if type == "array" then length else (.content // []) | length end')" -gt 0 ]; then
  echo 'The demo projects are already there'
  exit 0
fi

project() { call POST /projects "$(jq -n --arg n "$1" --arg d "$2" '{name:$n, description:$d}')" | jq -er .id; }
task() { call POST "/projects/$1/tasks" "$(jq -n --arg t "$2" --arg p "$3" '{title:$t, priority:$p}')" > /dev/null; }

portal="$(project 'Customer Portal' 'Self-service account and billing pages')"
task "$portal" 'Design the account page' HIGH
task "$portal" 'Show past invoices' MEDIUM
task "$portal" 'Write the help articles' LOW

release="$(project 'Release Automation' 'Checks that run before and after every release')"
task "$release" 'Add smoke tests' HIGH
task "$release" 'Alert when a deploy fails' MEDIUM
echo 'Created two demo projects with five tasks'
