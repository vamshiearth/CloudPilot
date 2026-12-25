#!/usr/bin/env bash
# Runs the whole system in Docker Compose, breaks one part at a time and checks what users
# would notice. Containers are really stopped or killed. Needs docker, curl and jq.
#
#   docker compose up -d --build --wait && scripts/failure-drill.sh
set -euo pipefail

API=${API:-http://localhost:8081}
RESULTS=${RESULTS:-failure-drill-results.md}
BODY=$(mktemp)
trap 'rm -f "$BODY"' EXIT
PASSED=0

fail() { echo "FAILED: $1"; [ -s "$BODY" ] && head -c 600 "$BODY"; exit 1; }

call() { # method path [json] -> prints the status, leaves the response in $BODY
  curl -sS -m 20 -o "$BODY" -w '%{http_code}' -X "$1" "$API$2" \
    -H 'Content-Type: application/json' ${TOKEN:+-H "Authorization: Bearer $TOKEN"} ${3:+-d "$3"}
}

expect() { # status method path [json]
  local want=$1 got; shift
  got=$(call "$@") || fail "$1 $2 did not answer"
  [ "$got" = "$want" ] || fail "$1 $2 returned $got, expected $want"
}

new_tenant() { # a fresh organization for each scenario
  local id password
  id=$(cat /proc/sys/kernel/random/uuid); password=$(cat /proc/sys/kernel/random/uuid)
  TOKEN=
  expect 201 POST /api/auth/register "$(jq -n --arg id "$id" --arg p "$password" \
    '{email:"drill-\($id)@example.test",password:$p,firstName:"Drill",lastName:"Owner",organizationName:"Drill \($id)"}')"
  expect 200 POST /api/auth/login "$(jq -n --arg id "$id" --arg p "$password" \
    '{email:"drill-\($id)@example.test",password:$p}')"
  TOKEN=$(jq -r .token "$BODY"); TENANT=$(jq -r .tenantId "$BODY")
}

create_project() { expect 201 POST /api/projects "$(jq -n --arg n "$1" '{name:$n,description:"drill"}')"; }

audit_count() { # how many audit entries mention a project
  [ "$(call GET '/api/audit/events?size=100')" = 200 ] || { echo 0; return; }
  jq --arg n "\"$1\"" '[.events[] | select(.description | contains($n))] | length' "$BODY"
}

audited() { # wait up to two minutes for exactly one entry
  for _ in $(seq 60); do
    [ "$(audit_count "$1")" = 1 ] && return
    sleep 2
  done
  fail "no single audit entry for \"$1\""
}

healthy() { # wait for a container to pass its health check
  for _ in $(seq 60); do
    [ "$(docker inspect -f '{{.State.Health.Status}}' "$1")" = healthy ] && return
    sleep 2
  done
  fail "$1 did not become healthy"
}

send_raw() { # key value, straight to the topic
  printf '%s|%s\n' "$1" "$2" | docker exec -i cloudpilot-kafka /opt/kafka/bin/kafka-console-producer.sh \
    --bootstrap-server localhost:9092 --topic cloudpilot.events \
    --reader-property parse.key=true --reader-property key.separator='|' >/dev/null
}

passed() { PASSED=$((PASSED + 1)); echo "PASS $PASSED. $1: $2"; echo "| $PASSED | $1 | $2 | Passed |" >> "$RESULTS"; }

{ echo "| # | What was broken | What was checked | Result |"; echo "| --- | --- | --- | --- |"; } > "$RESULTS"

echo "Baseline: everything running"
new_tenant; create_project "Baseline"; audited "Baseline"

docker stop cloudpilot-redis >/dev/null
new_tenant; create_project "Without Redis"
expect 200 GET /api/tenants/current/subscription
[ "$(jq .currentProjects "$BODY")" = 1 ] || fail "wrong usage without Redis"
docker start cloudpilot-redis >/dev/null; healthy cloudpilot-redis
passed "Redis stopped" "Projects save and plan usage is read from PostgreSQL"

docker stop cloudpilot-kafka >/dev/null
new_tenant; create_project "Without Kafka"
docker start cloudpilot-kafka >/dev/null; healthy cloudpilot-kafka
audited "Without Kafka"
passed "Kafka stopped" "The project saves, and its audit entry appears once Kafka is back"

docker stop cloudpilot-audit >/dev/null
new_tenant; create_project "Without Audit Service"
docker start cloudpilot-audit >/dev/null; healthy cloudpilot-audit
audited "Without Audit Service"
passed "Audit Service stopped" "The project saves, and its audit entry appears after the restart"

docker stop cloudpilot-kafka >/dev/null
new_tenant; create_project "Before the crash"
docker kill cloudpilot-core >/dev/null
docker start cloudpilot-kafka >/dev/null; healthy cloudpilot-kafka
docker start cloudpilot-core >/dev/null; healthy cloudpilot-core
audited "Before the crash"
passed "Core killed with an event still waiting" "The event is sent after the restart"

new_tenant
send_raw "$TENANT" 'this is not an event'
create_project "After the bad message"; audited "After the bad message"
docker exec cloudpilot-kafka /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 \
  --topic cloudpilot.events.dlt --from-beginning --timeout-ms 15000 2>/dev/null \
  | grep -q 'this is not an event' || fail "the bad message is not in the dead-letter topic"
passed "Unreadable message in the stream" "It is set aside and the next event is still recorded"

new_tenant
EVENT=$(jq -cn --argjson t "$TENANT" --arg id "$(cat /proc/sys/kernel/random/uuid)" --arg at "$(date -u +%FT%TZ)" \
  '{eventId:$id,eventType:"PROJECT_CREATED",tenantId:$t,userId:1,occurredAt:$at,data:{projectId:1,projectName:"Delivered twice"}}')
send_raw "$TENANT" "$EVENT"; send_raw "$TENANT" "$EVENT"
create_project "After the duplicate"; audited "After the duplicate"; audited "Delivered twice"
passed "Same event delivered twice" "It is recorded once"

echo "All $PASSED scenarios passed."
