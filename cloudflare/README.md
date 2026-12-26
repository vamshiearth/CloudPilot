# CloudPilot on Cloudflare and Supabase

A second deployment, separate from the one on Netlify and Render. It lives on the `cloudflare` branch,
and comes in two versions that share everything except where the Java backend runs.

## Free version

```text
Browser -> Worker (free) -> website files
                         -> Render (free): the Java backend -> Supabase (free)
```

1. **Supabase:** set the database password. For another project, change `SUPABASE_DB_ADDRESS` in `render.yaml` too.
2. **Render:** New → Blueprint → this repository, branch `cloudflare`. `render.yaml` sets up all three backends,
   and Render asks once for the database password, and for a DealFlow demo password of your choice.
3. **GitHub:** add the secrets `CLOUDFLARE_API_TOKEN` ("Edit Cloudflare Workers" template) and
   `CLOUDFLARE_ACCOUNT_ID` to this repository only, then run the "Free sites" workflow.

Render redeploys a backend by itself after a push. For a change to any of the three websites, run "Free sites" again.

Good to know:

- A free backend stops after 15 quiet minutes. The Worker holds the next request until it is up again.
- All free services in a Render workspace share 750 hours a month. If they run out, all of them stop until next month.
- Supabase pauses a free project after a week without activity. It can be turned on again in the dashboard.

## Paid version

The backend runs on Cloudflare too, in a container. It wakes faster, and needs the Workers Paid plan.

```text
Browser -> Worker -> website files (frontend/dist)
                 -> container: the Java backend -> Supabase, schema "cloudpilot"
```

The container starts on the first request and stops after a quiet period, so the first visit
after a break has to wait for it. There is never more than one instance.

### Deploying

Every push to `cloudflare` runs `.github/workflows/cloudflare.yml`. It builds everything, tries the
container against a database set up like Supabase, and then deploys. It needs these repository secrets
(Settings → Secrets and variables → Actions):

| Secret | Where it comes from |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | Cloudflare → API tokens. Use the "Edit Cloudflare Workers" template and add **Containers: Edit** |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare → Workers, on the right |
| `SUPABASE_DB_URL` | Supabase → Connect → **Session pooler**, with the password filled in |

Containers need the Workers Paid plan. The app's database password and JWT key are made on the
first deploy and stored only as Worker secrets.

The three apps share one Supabase project. Each has its own schema and its own login, which cannot read the others.

Redis runs inside the container, because it only holds a cache and rate limits. There is no Kafka, so events
wait in the outbox table and the Activity page stays empty, as on the Netlify demo.

### Good to know

- Wrangler prints a notice that this way of scheduling containers is being replaced. It still works.
  Moving later is safe, because all data is in Supabase.
