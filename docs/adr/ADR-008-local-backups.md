# ADR-008: Local, encrypted backups only (no cloud backup service)

- Status: Accepted
- Date: 2026-12-03
- Related: [07-environments-deployment](../architecture/07-environments-deployment.md) section 9, [12-nfr-scalability-observability](../architecture/12-nfr-scalability-observability.md) section 11

## Context

ATOL decided against cloud backup services (cost, data-control preference). The platform stores operational and personal data (vendors, contacts, communications) and must meet RPO 24 h / RTO 4 h targets with a quarterly restore test.

## Decision

Back up **locally** with scripts scheduled from cron, encrypted before they leave the primary data path:

- PostgreSQL: nightly `pg_dump -Fc`, integrity-checked with `pg_restore --list`, `gpg`-encrypted, 30 daily + 12 monthly retained; pre-deploy dumps kept 14 days.
- Files: nightly `rsync` hard-link snapshots (30 days). Config and secrets: weekly encrypted archive and after changes.
- Second copies: nightly to a **second disk** on the VPS and **pulled by ATOL's office NAS** over SSH (read-only restricted key; the server holds no NAS credentials).
- Status is written to `status.json`; failures or staleness (> 26 h) alert admins; a weekly "all good" digest is sent.
- WAL archiving for point-in-time recovery arrives in Phase 2 (RPO 1 h).
- The GPG private key is held offline by ATOL and the Splicity lead.
- **Quarterly restore drill** to the staging VPS with a timed runbook (target <= 4 h).

## Consequences

- Positive: no recurring cloud cost, data stays under ATOL control, simple scripts.
- Negative: a site-level disaster affecting both the VPS provider and the office is not covered; losing the GPG key makes backups unreadable; the provider host snapshot is the only off-host copy besides the NAS. ATOL accepts these residual risks; they are listed in the risk register. Revisit if an off-site copy becomes acceptable.
- Backup discipline depends on monitoring and the quarterly drill.

## Alternatives considered

| Option | Why not |
|---|---|
| Cloud object storage backups (S3, Backblaze) | declined by ATOL; remains a future option through the same scripts (`rclone`) |
| Provider snapshots only | not application-consistent, coarse restore granularity, same-provider risk |
| Replica DB as backup | replicates corruption and deletes; not a backup |
