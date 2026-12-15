# Infrastructure and hosting comparison

- **Date:** 15 Dec 2026.
- **Decision:** O-46, open.
- **Restrictions:** nothing has been bought or activated.

**How the prices were checked:**

- Prices come from provider pages and documentation seen on 15 Dec 2026.
- Where a figure comes from a secondary source, or could not be checked, it is marked as an **estimate**.
- Recheck every price on the day of the decision.

## 1. Principles

- **No new kinds of infrastructure.** Postgres, Redis and object storage, plus a CDN and email.
- **Security and data integrity are never traded for zero cost.** Production needs point-in-time recovery or WAL backups, TLS everywhere, secrets kept outside git, and MFA on every provider account.
- **One region** close to the users. The core audience is in the Middle East and North Africa, so an EU region (Germany or Finland) is a good fit. Latency to Cairo from Central Europe is typically under 100 ms (an estimate, to be measured in the alpha).
- **Every paid item needs owner approval** before it is activated.

## 2. Prices used

| Item                                              | Price                                                                                                                   | Notes                                                                                                                                                                                                                                 |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hetzner Cloud CAX11 (2 ARM vCPU, 4 GB RAM, 40 GB) | €4.49 a month, plus €0.50 for IPv4 (June 2026 prices)                                                                   | Hetzner raised prices on 1 Apr and 15 Jun 2026. An independent tracker saw the cost-optimized line (CX and CAX) **unavailable to order** on several dates in Sep–Oct 2026. Larger "regular performance" plans exist (price to check). |
| Neon Postgres, Free                               | 100 CU-hours of compute and 1 GB of storage per project each month; compute scales to zero after 5 minutes idle         | For development and private testing only                                                                                                                                                                                              |
| Neon Postgres, Launch                             | $0.106 per CU-hour of compute, $0.35 per GB-month of storage, no monthly minimum                                        | The point-in-time restore window per plan was not checked                                                                                                                                                                             |
| Cloudflare R2                                     | Free each month: 10 GB of storage, 1M Class A and 10M Class B operations. Then $0.015 per GB-month. **Egress is free.** | —                                                                                                                                                                                                                                     |
| Email, Brevo free plan                            | 300 emails a day                                                                                                        | Fine for alpha and pilot volumes                                                                                                                                                                                                      |
| Email, Amazon SES                                 | $0.10 per 1,000 emails                                                                                                  | **New SES accounts lost the free tier on 21 Jul 2026**                                                                                                                                                                                |
| Vercel                                            | Its pricing page lists Pro at $20 a month per developer seat. It does not say whether Hobby allows commercial use.      | Not recommended: the frontend runs on our own server next to the API                                                                                                                                                                  |
| Web push                                          | Free (browser push services, VAPID)                                                                                     | —                                                                                                                                                                                                                                     |
| Video                                             | YouTube embed: $0. Managed providers: see the broadcast cost document.                                                  | —                                                                                                                                                                                                                                     |

## 3. Configurations

### A. Development and private testing (now)

| Component                 | Choice                                                               | Monthly cost                                         |
| ------------------------- | -------------------------------------------------------------------- | ---------------------------------------------------- |
| Frontend, backend, worker | **Local Docker Compose** (exists), on developer machines             | $0                                                   |
| CI                        | GitHub Actions (existing workflow)                                   | $0 within GitHub's included minutes (not re-checked) |
| PostgreSQL                | Local container; optionally Neon Free for shared private testing     | $0                                                   |
| Redis                     | Local container                                                      | $0                                                   |
| Object storage            | Local disk driver; optionally an R2 bucket inside the free tier      | $0                                                   |
| WebSockets                | Same process as the API                                              | $0                                                   |
| Jobs                      | pg-boss in a local worker process                                    | $0                                                   |
| Email                     | Mailpit locally (exists); optionally Brevo free for real inbox tests | $0                                                   |
| Push                      | VAPID keys for development                                           | $0                                                   |
| Monitoring                | Logs locally                                                         | $0                                                   |
| Backups                   | Not needed (test data only)                                          | $0                                                   |
| CDN                       | None                                                                 | $0                                                   |
| Video                     | Unlisted YouTube test streams                                        | $0                                                   |
| **Total**                 |                                                                      | **$0**                                               |

**For the internal alpha** (real devices over the internet), add **one small VPS** (for example a 4 GB ARM VM; about €5 a month at June 2026 prices, if the line can be ordered) with Caddy and TLS, Docker Compose, and Neon Free or Postgres on the VM. **This is a paid item and needs approval.**

**Not recommended:** exposing the owner's PC through a tunnel. It is free, but it is not production-safe.

**Limits:**

- No high availability.
- Neon Free compute pauses after 5 minutes idle, so the first request is slower.
- 1 GB of data per project.

### B. Initial public launch (pilot → public beta)

**Capacity assumption (Part 09, year 1):** up to 1,500 concurrent users, 300 simultaneous matches, global chat at 20 messages a second.

| Component                                                | Choice                                                                                                                                                                                                                                    | Monthly cost (estimate)                                                                                              |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Frontend (Next.js) + backend (NestJS HTTP and WebSocket) | One VPS, 4–8 vCPU and 8–16 GB, Docker Compose, Caddy (TLS, HTTP/2, WebSocket proxy)                                                                                                                                                       | **€15–40** (estimate; Hetzner plans to price on the day)                                                             |
| Background jobs                                          | pg-boss worker on the same VPS, separate process                                                                                                                                                                                          | included                                                                                                             |
| PostgreSQL                                               | **Option B1:** Neon Launch, managed, EU region; about 0.5–1 CU always on (0.5 CU × 730 h × $0.106 ≈ $39; 1 CU ≈ $77) plus storage at $0.35 a GB. **Option B2:** Postgres on a second VPS, with WAL archiving to R2 (pgBackRest or WAL-G). | B1: **~$45–90**. B2: **€8–20**, plus more work for us.                                                               |
| Redis                                                    | On the app VPS, AOF on. It is not critical state: rate limits, pub/sub, cache.                                                                                                                                                            | included                                                                                                             |
| Object storage                                           | R2 (evidence, media, backups)                                                                                                                                                                                                             | **$0–5** (an estimated 18 GB a month of evidence → about $0.30 a month after the free 10 GB, growing with retention) |
| WebSockets                                               | Same API process; Redis adapter ready for a second instance                                                                                                                                                                               | included                                                                                                             |
| Email                                                    | Brevo free → SES when volume passes 300 a day                                                                                                                                                                                             | **$0–10**                                                                                                            |
| Push                                                     | Web Push with VAPID                                                                                                                                                                                                                       | $0                                                                                                                   |
| Monitoring                                               | Self-hosted Uptime Kuma, plus error tracking on a free tier or self-hosted GlitchTip; JSON logs on disk with rotation                                                                                                                     | **$0** (free tier limits to check)                                                                                   |
| Backups                                                  | B1: Neon's restore, **plus** a nightly `pg_dump` to an R2 bucket in a separate account. B2: WAL archiving plus nightly dumps. Monthly restore drill.                                                                                      | in storage                                                                                                           |
| CDN                                                      | Cloudflare free plan in front (static assets, DDoS protection)                                                                                                                                                                            | $0                                                                                                                   |
| Video                                                    | YouTube embed                                                                                                                                                                                                                             | $0                                                                                                                   |
| **Total**                                                |                                                                                                                                                                                                                                           | **≈ $60–140 a month** (B1), or **≈ $25–70** (B2)                                                                     |

**Limits:**

- A single app server is a single point of failure. Planned restarts are fine; an unplanned outage stops the site until the VM recovers.
- Acceptable for a pilot and beta at 99.5% availability.

**My recommendation:** **B1**. Managed point-in-time recovery for the competition record is worth about $40 a month more than running Postgres ourselves.

### C. Growing international community

**Capacity assumption:** up to about 10,000 concurrent users, 1,500 simultaneous matches, heavy global chat.

| Component                | Choice                                                                          | Monthly cost (estimate)  |
| ------------------------ | ------------------------------------------------------------------------------- | ------------------------ |
| Frontend and backend     | 2–3 app VMs behind a load balancer, sticky WebSockets                           | €60–200                  |
| Workers                  | 1–2 dedicated worker VMs                                                        | €15–60                   |
| PostgreSQL               | Neon Scale ($0.222 per CU-hour) or another managed Postgres with a read replica | $200–600                 |
| Redis                    | Dedicated VM or managed Redis, with a replica                                   | €10–60                   |
| Object storage           | R2                                                                              | $5–50                    |
| Email                    | SES                                                                             | $10–50                   |
| Push                     | Web Push                                                                        | $0                       |
| Monitoring               | Paid error tracking and metrics, or a self-hosted stack                         | $0–100                   |
| Backups                  | PITR plus cross-account dumps                                                   | in storage               |
| CDN                      | Cloudflare (free, or Pro if needed)                                             | $0–25                    |
| Video                    | Managed provider only after O-34; see the broadcast cost document               | separate                 |
| **Total, without video** |                                                                                 | **≈ $300–1,100 a month** |

## 4. Upgrade paths, with no re-architecture

1. **A → B:**
   - Same containers.
   - Point the database URL at Neon.
   - Switch storage to the R2 driver.
   - Add Caddy and TLS.
   - Deploy through the CI pipeline.
2. **B → C:**
   - Add a second app VM and a load balancer.
   - Move the worker to its own VM.
   - Turn on the Redis adapter. It is already designed in.
3. **Database:** scale up the CU size; add a read replica only when p95 reads need it.
4. **Region:** a second region is a long-term option. It is not needed for the first market.

## 5. Decision needed now

**Batch 1:** approve configuration A as the current setup (no cost).

**Later:**

- The alpha VPS (about €5 a month).
- Option B1's budget, when the pilot is near.
