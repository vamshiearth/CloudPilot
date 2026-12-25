#!/usr/bin/env bash
# Runs the whole system in Docker Compose, breaks one part at a time and checks what users
# would notice. Containers are really stopped or killed. Needs docker, curl and jq.
#
#   docker compose up -d --build --wait && scripts/failure-drill.sh
set -euo pipefail

API=${API:-http://localhost:8081}
WEB=${WEB:-http://localhost:3000}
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

answers() { # like expect, but keeps trying for a minute
  local want=$1; shift
  for _ in $(seq 30); do
    [ "$(call "$@" || true)" = "$want" ] && return
    sleep 2
  done
  fail "$1 $2 did not recover"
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

new_tenant; create_project "Before the database stopped"
docker stop cloudpilot-postgres >/dev/null
# Without a login, as Kubernetes calls them
[ "$(TOKEN='' call GET /actuator/health/readiness || true)" != 200 ] || fail "Core says it is ready without its database"
TOKEN='' expect 200 GET /actuator/health/liveness
[ "$(call GET /api/projects)" = 500 ] || fail "Core should answer with an error, not hang, without its database"
docker start cloudpilot-postgres >/dev/null; healthy cloudpilot-postgres
answers 200 GET /api/projects
create_project "After the database returned"
audited "Before the database stopped"; audited "After the database returned"
passed "PostgreSQL stopped" "Core reports it is not ready and answers with errors instead of hanging, then recovers without a restart, with nothing lost"

docker stop cloudpilot-kafka >/dev/null
new_tenant; create_project "Before the crash"
docker kill cloudpilot-core >/dev/null
[ "$(curl -s -m 10 -o /dev/null -w '%{http_code}' "$WEB/")" = 200 ] || fail "the web page needs Core to load"
docker start cloudpilot-kafka >/dev/null; healthy cloudpilot-kafka
docker start cloudpilot-core >/dev/null; healthy cloudpilot-core
audited "Before the crash"
passed "Core API killed with an event still waiting" "The web page still loads, and the event is sent after the restart"

docker stop cloudpilot-frontend >/dev/null
new_tenant; create_project "Without the frontend"
docker start cloudpilot-frontend >/dev/null; healthy cloudpilot-frontend
[ "$(curl -s -m 10 -o /dev/null -w '%{http_code}' "$WEB/api/health")" = 200 ] || fail "the frontend cannot reach Core"
passed "Frontend stopped" "The API keeps working, and the frontend reconnects to it"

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
