# CloudPilot

CloudPilot is a multi-tenant SaaS operations platform for teams that need to plan work, manage access, understand usage, and operate services with better visibility. It combines project delivery, team administration, subscriptions, cost intelligence, audit history, and observability in one application.

## Deployment Status

A demo runs on free hosting: [cloudpilot.vamshiboston.workers.dev](https://cloudpilot.vamshiboston.workers.dev), with a second copy at [cloudpilot-demo.netlify.app](https://cloudpilot-demo.netlify.app).

- **The front page needs no server.** It tells the story of the app, then lets you use it with made-up companies and switch off the parts it runs on. Behind the app is a small stand-in for the server ([frontend/src/demo](frontend/src/demo)) that runs in the browser and follows the same rules as the Java services.
- **Signing in uses the real server.** It has no Kafka, so its Activity page stays empty.

The AWS EKS deployment was temporary. It was destroyed after validation to avoid ongoing charges, and its old public URL no longer works.

The repository still contains the Docker, Kubernetes, Terraform, and GitHub Actions foundations for a future deployment. No AWS resources are created automatically by cloning this repository.

## What CloudPilot provides

- **Work management:** Plan projects on a board, a list or a calendar, give tasks to people, start from ready-made projects, and find anything with Ctrl K.
- **Team operations:** Invite members and manage OWNER, ADMIN, and MEMBER permissions. One account can belong to several companies.
- **Subscriptions:** Track plans, usage, limits, feature access, and invitations.
- **Cost Intelligence:** Review budgets, projections, service breakdowns, anomaly signals, and advisory optimization insights.
- **Activity and audit:** Follow product activity in Core and persist audit events through the independent Audit Service.
- **Observability:** Inspect Prometheus metrics, Grafana dashboards, and OpenTelemetry traces through Tempo.
- **Noisy-neighbor signals:** Identify disproportionate tenant workload without throttling or changing tenant traffic.
- **Multi-tenant security:** Derive tenant context from the authenticated server-side principal and enforce permissions at the API boundary.
- **Deployment options:** Run locally with Docker Compose or deploy with the included Kubernetes and Terraform foundations.

## How the application is used

1. An **OWNER** creates an organization, chooses a subscription, manages members, sets access rules, and reviews cost and platform health.
2. An **ADMIN** invites people, assigns roles, organizes projects, and keeps the operating flow ready for the team.
3. A **MEMBER** works on assigned projects and tasks, updates progress, and collaborates with the right context.
4. CloudPilot turns activity, workload, cost, and service-health data into signals that help the organization act before issues become surprises.

## Architecture

```text
React / Nginx -> Core Backend -> PostgreSQL
                         |      -> Redis
                         |      -> Kafka -> Audit Service -> Audit PostgreSQL
                         |
                         -> Micrometer -> Prometheus -> Grafana
                         -> OpenTelemetry Agent -> OTel Collector -> Tempo
```

The frontend sends `/api` requests to the Core Backend. Core owns business operations and publishes audit events to Kafka. The independent Audit Service consumes those events and stores them separately. Monitoring and tracing are kept outside the main business path so an observability outage does not stop normal work.

## Try the front page

```bash
cd frontend
npm ci
npm run dev
```

You only need Node.js for this. Open [http://localhost:5173](http://localhost:5173) and scroll. Under "Go on, use it" is the app itself. Under "Parts fail. Your work doesn't." you can switch the message queue off, save a project, and watch its history arrive once the queue is back.

- The opening scene is three.js ([frontend/src/landing/room.ts](frontend/src/landing/room.ts)). It measures the visitor's screen and graphics card first and picks a sharpness that keeps every frame smooth. Without WebGL the page shows a still picture instead.
- The pictures come from the running app. After a change to its look, run `npm run build && npm run preview`, then `npm run images` in a second terminal.

## Technology

| Area | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite, Nginx |
| Core API | Spring Boot, Java 21 |
| Data | PostgreSQL 16 |
| Cache | Redis 7 |
| Events | Apache Kafka 4 |
| Audit | Independent Spring Boot service and audit database |
| Metrics | Micrometer, Prometheus, Grafana |
| Tracing | OpenTelemetry Collector and Grafana Tempo |
| Infrastructure | Docker Compose, Kubernetes, Terraform, AWS foundations |

## Run locally with Docker Compose

### Prerequisites

- Docker Desktop with Docker Compose

Create a local `.env` file in the repository root:

```env
POSTGRES_PASSWORD=choose-a-password
JWT_SECRET=output-of-the-command-below
```

`JWT_SECRET` must be at least 32 random bytes in Base64. Core refuses to start without it:

```bash
openssl rand -base64 48
```

Never commit `.env`.

Start the full environment:

```bash
docker compose up -d --build
```

Open the application at [http://localhost:3000](http://localhost:3000/).

This is the recommended local run path. It starts the frontend, Core Backend, Audit Service, PostgreSQL databases, Redis, and Kafka together without using AWS.

Useful commands:

```bash
docker compose ps
docker compose logs -f
docker compose logs -f core-backend
docker compose logs -f audit-service
docker compose down
```

To remove persistent PostgreSQL and Kafka volumes as well:

```bash
docker compose down -v
```

### Compose ports

| Service | Port |
| --- | ---: |
| Frontend | 3000 |
| Core Backend | 8081 |
| Audit Service | 8082 |
| PostgreSQL | 5433 |
| Redis | 6379 |
| Kafka | 9092 |

PostgreSQL and Kafka use named Docker volumes. Redis is an ephemeral cache. The frontend is served by Nginx and proxies `/api` requests over the Compose network.

## Work on it in VS Code

You need Docker Desktop, Python 3, Node.js 22 and, to set breakpoints, Java 21 or newer. Open the folder in VS Code, then:

1. **Terminal > Run Task > 1. Set up (once)** writes `.env` with random secrets, starts the whole system, adds demo accounts and signs in with one of them.
2. Open [http://localhost:3000](http://localhost:3000/) and sign in as `john@acme.test` with the password in `backend/dev-seed.sql`.
3. **Run and Debug > Start everything** runs Core, the Audit Service and the website from your code, with breakpoints, at [http://localhost:5173](http://localhost:5173/).
4. **Terminal > Run Task > 2. Check everything before a push** runs the same tests as CI, in containers of their own.

`python scripts/dev.py --help` lists the same commands for a terminal. This setup uses ports 5437, 6380 and 9094 for PostgreSQL, Redis and Kafka, and the name `cloudpilot-local`, so an older copy keeps its data. The failure drill still runs only in CI.

## Kubernetes deployment

The `k8s/` directory contains a Docker Desktop Kubernetes deployment with PostgreSQL, Redis, Kafka, Core, Audit, Frontend, Prometheus, Grafana, Tempo, the OpenTelemetry Collector, Kafka Exporter, and Blackbox Exporter.

Prerequisites:

- Docker Desktop with Kubernetes enabled
- `kubectl`
- Local images for the Core Backend, Audit Service, and frontend

Apply the base resources:

```bash
kubectl config current-context
kubectl apply -f k8s/namespace.yaml
kubectl config set-context --current --namespace=cloudpilot
kubectl apply -f k8s/configmap.yaml
kubectl create secret generic cloudpilot-secrets --from-env-file=.env
```

Start infrastructure and initialize Kafka:

```bash
kubectl apply -f k8s/postgres.yaml
kubectl apply -f k8s/redis.yaml
kubectl apply -f k8s/kafka.yaml
kubectl get pods
kubectl apply -f k8s/kafka-topic-job.yaml
kubectl get jobs
```

Deploy the application:

```bash
kubectl apply -f k8s/audit-service.yaml
kubectl apply -f k8s/core-backend.yaml
kubectl apply -f k8s/frontend.yaml
```

Open the Kubernetes frontend at [http://localhost:30000](http://localhost:30000/).

## Observability

The Kubernetes configuration exposes these local endpoints:

| Component | URL |
| --- | --- |
| Frontend | `http://localhost:30000` |
| Prometheus | `http://localhost:30090` |
| Grafana | `http://localhost:30091` |

The provisioned **CloudPilot Overview** Grafana dashboard includes request rates and errors, latency, JVM and CPU data, database pools, audit processing, Kafka health and consumer lag, Redis fallback activity, and aggregate tenant workload indicators. Prometheus metrics intentionally do not contain tenant IDs as labels.

Core keeps its metrics endpoints closed unless `METRICS_PUBLIC=true`, which the Kubernetes manifests set because Prometheus scrapes it inside the cluster. Core and Audit expose:

```text
/actuator/health
/actuator/metrics
/actuator/prometheus
```

OpenTelemetry traces are sent to the Collector and stored in Tempo. The main provisioning files are `k8s/grafana-cloudpilot-overview.json`, `k8s/grafana-dashboard-configmap.yaml`, `k8s/grafana-dashboard-provider.yaml`, `k8s/otel-collector.yaml`, and `k8s/tempo.yaml`.

For local Kubernetes use, PostgreSQL, Kafka, and Tempo have persistent storage. Redis, Prometheus, Grafana, the Collector, exporters, and application pods are disposable or configuration-reprovisioned workloads. Prometheus history is lost after pod replacement.

## Cost Intelligence

Cost Intelligence is tenant-aware and available through authenticated APIs and the React dashboard. It currently supports:

- Simulated daily cost data
- Budget tracking and monthly projections
- Cost by service
- Anomaly detection
- Advisory optimization insights
- Aggregate Prometheus cost metrics
- Grafana visualization

An AWS Cost Explorer adapter boundary and mapper are included for future integration. AWS billing integration is **disabled** in the current build and does not create an AWS client or make AWS API calls.

## Tenant isolation and workload signals

Tenant identity is derived from the authenticated server-side context. Client-provided tenant IDs are not used to override it. OWNER and ADMIN capabilities are enforced by role and permission checks, while MEMBER access is limited to operational project and task actions.

Noisy-neighbor detection is observation-only. It tracks request pressure, latency pressure, error rate, and recent activity to classify workload as `NORMAL`, `ELEVATED`, or `NOISY_CANDIDATE`. It does not throttle, reject, downgrade, or terminate tenant traffic.

Rate limiting is separate. Each tenant gets a token bucket in Redis, shared by every Core instance: 120 requests at once and 600 a minute by default. Beyond that, requests get `429 Too Many Requests` with a `Retry-After` header. Change it with `RATE_LIMIT_BURST` and `RATE_LIMIT_PER_MINUTE`, or turn it off with `RATE_LIMIT_ENABLED=false`.

Plan limits hold under simultaneous requests: the tenant row is locked while projects, members or owners are counted.

An OWNER can inspect the current tenant assessment with:

```text
GET /api/tenant/workload/me/assessment
```

The detector state is pod-local and resets when Core restarts. A multi-replica production deployment would require shared or aggregated detector state.

## Reliability notes

- If Redis is down, plan usage is read from PostgreSQL and requests are not rate limited.
- Each event is saved in the same transaction as its change (a transactional outbox) and sent to Kafka afterwards. If Kafka is down, events wait in PostgreSQL and go out in order when it returns.
- An event can be sent twice, for example after a crash. The Audit Service records each event ID once.
- If the audit database is down, the Audit Service waits for it. A message that can never be saved goes to `cloudpilot.events.dlt`, so the events behind it are still recorded.
- Readiness checks cover the database. Liveness checks only cover the process.
- `scripts/failure-drill.sh` stops each of the six parts of the running system in turn (Redis, Kafka, the Audit Service, PostgreSQL, Core and the frontend), sends two kinds of bad message, and checks the result. It runs in CI on every pull request. See [failure drill](docs/failure-drill.md).
- Local monitoring is not internet-facing by default.

## Development

### Run services without Docker

Docker Compose is recommended because the backend depends on PostgreSQL, Redis, and Kafka. If those services are already running locally, start the Core Backend and frontend separately:

Start the Core Backend in one terminal:

```powershell
cd backend
.\mvnw.cmd spring-boot:run
```

Start the frontend in another terminal:

```powershell
cd frontend
npm install
npm run dev
```

The Vite development server normally opens at [http://localhost:5173](http://localhost:5173/). The backend runs at `http://localhost:8081` when started through the Compose environment; check the active configuration if running it directly.

### Local prerequisites

- Docker Desktop with Docker Compose
- Node.js and npm for frontend development
- Java 21 for running the backend directly
- Maven is not required when using the checked-in Maven wrapper

### Build and validate

Build the frontend:

```bash
cd frontend
npm install
npm run build
npm run lint
```

Test it in a real browser, with the Compose system running:

```bash
cd frontend
npx playwright install chromium
npm run test:e2e
```

Only the test marked `@full-stack` needs the server. The others use the stand-in from [frontend/src/demo](frontend/src/demo), so `npm run preview` is enough for them: `APP_URL=http://localhost:4173 npx playwright test --grep-invert @full-stack`.

Test and build the Core Backend. The tests need PostgreSQL and Redis:

```bash
docker run -d --name cp-test-db -p 5432:5432 -e POSTGRES_PASSWORD=cloudpilot -e POSTGRES_DB=cloudpilot_db postgres:16-alpine
docker run -d --name cp-test-redis -p 6379:6379 redis:7-alpine
cd backend
./mvnw clean verify -Dcloudpilot.redis.integration=true
```

The Audit Service tests need a PostgreSQL database named `cloudpilot_audit_db` and its password in `AUDIT_DB_PASSWORD`. Kafka runs inside the tests. On Windows, use `mvnw.cmd`. CI runs both suites on every pull request.

The main project directories are:

```text
backend/        Core Spring Boot service
audit-service/  Independent audit consumer and API
frontend/       React application
docker/         PostgreSQL initialization
k8s/            Kubernetes and observability manifests
scripts/        Local workload and validation scripts
terraform/      AWS infrastructure (not running now)
```

## Terraform AWS foundation

The `terraform/` directory describes the AWS deployment foundation. It was used for a temporary EKS deployment, which has now been destroyed. The configuration remains available for a future, intentional deployment, but `terraform apply` can create billable AWS resources and must not be run casually.

The plan includes:

- VPC networking with public and private subnets
- EKS and a managed node group
- ECR repositories for Core, Audit, and Frontend images
- Encrypted EBS gp3 storage through the CSI driver
- IAM roles and EKS Pod Identity
- Secrets Manager containers without committed secret values
- AWS Load Balancer Controller and ALB ingress foundations

The showcase configuration keeps NAT Gateway, MSK, RDS, and ElastiCache out of the current plan. Review and customize the Terraform variables before any production deployment.

## Status

CloudPilot is an active project prototype. The AWS environment is intentionally offline to avoid recurring EKS, compute, load balancer, networking, storage, and related charges. Use Docker Compose for local development. Review the configuration, security controls, persistence choices, and observability retention before creating another production deployment.
