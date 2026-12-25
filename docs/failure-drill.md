# Failure drill

`scripts/failure-drill.sh` starts from the full Docker Compose system, breaks one part at a time and checks what a user would notice. Containers are really stopped or killed.

| # | What is broken | What must still be true |
| --- | --- | --- |
| 1 | Redis stopped | Projects save, and plan usage is read from PostgreSQL |
| 2 | Kafka stopped | The project saves, and its audit entry appears once Kafka is back |
| 3 | Audit Service stopped | The project saves, and its audit entry appears after the restart |
| 4 | PostgreSQL stopped | Core reports it is not ready and answers with errors instead of hanging, then recovers without a restart, with nothing lost |
| 5 | Core API killed with an event still waiting | The web page still loads, and the event is sent after the restart |
| 6 | Frontend stopped | The API keeps working, and the frontend reconnects to it |
| 7 | Unreadable message in the stream | It is set aside, and the next event is still recorded |
| 8 | Same event delivered twice | It is recorded once |

Run it yourself:

```bash
docker compose up -d --build --wait
scripts/failure-drill.sh
```

The [CloudPilot Failure Drill](../../../actions/workflows/failure-drill.yml) workflow runs it on every pull request and puts the results table on the run's summary page.

The drill uses one instance of each service on one machine. It does not cover losing the data on a disk, a network split, or several failures at once.
