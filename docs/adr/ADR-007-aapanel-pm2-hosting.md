# ADR-007: Single aaPanel VPS with Nginx and PM2

- Status: Accepted
- Date: 2026-12-03
- Related: [07-environments-deployment](../architecture/07-environments-deployment.md), [12-nfr-scalability-observability](../architecture/12-nfr-scalability-observability.md)

## Context

ATOL wants a client-owned, low-cost, India-hosted deployment that their IT can see and operate with a panel, without Kubernetes or container skills. Load is modest (doc 12). The team needs zero-downtime deploys, TLS, logs and a simple backup story.

## Decision

Host production on **one Linux VPS (Ubuntu 24.04, 8 vCPU / 16 GB)** managed with **aaPanel**: Nginx (TLS via Let's Encrypt, static web build, reverse proxy with WebSocket upgrade, rate limits), PostgreSQL 16, Redis 7 (queue Redis `noeviction` plus cache Redis LRU), and Node 20 under **PM2** (`atol-api` cluster x4, `atol-worker` cluster x2). A smaller staging VPS mirrors it. Releases are rsynced to `/srv/atol/releases/<sha>`, migrated forward-only (expand/contract), switched by symlink and reloaded with `pm2 reload`, health-gated with one-command rollback. CI/CD runs on GitHub Actions. Docker Compose is used for local development only.

## Consequences

- Positive: simple, cheap, understandable to ATOL IT; no orchestration layer; fast deploys; good enough for 99.5 % business-hours availability.
- Negative: single point of failure, manual OS patching, the panel is an extra attack surface (mitigated: custom port, IP allow-list, 2FA), vertical scaling first. The scale path to separate DB/Redis/worker/app hosts is documented (doc 12 section 7).
- Reproducibility relies on scripts and runbooks rather than containers; the `infra/` scripts stay authoritative.

## Alternatives considered

| Option | Why not |
|---|---|
| Docker / Kubernetes | operational skill and cost overhead for ATOL; unnecessary at this load |
| Managed cloud PaaS (RDS, ECS, ...) | recurring cost and the client preference for owning the server |
| Docker Compose in production | viable, but aaPanel plus PM2 matches ATOL's operating model and tooling |
