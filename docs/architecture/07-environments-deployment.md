# 07 - Environments and Deployment

Status: draft v0.1. Hosting decision: single **aaPanel** Linux VPS (Nginx, PM2, PostgreSQL 16, Redis 7), local backups only (ADR-007, ADR-008). Libraries are in [08-package-catalog](./08-package-catalog.md) (the approved list; deployment tooling such as `pm2`, `pm2-logrotate`, `fastlane`, `gitleaks`, `jq`, `gpg` is listed there or in section 7 and follows the same "no hand-rolled code" rule); capacity and scale-out in [12-nfr-scalability-observability](./12-nfr-scalability-observability.md).

## 1. Environments

| Env | URL | Host | Data | Integrations |
|---|---|---|---|---|
| local | `http://localhost:5173` (web), `:3000` (api) | developer machine + Docker Compose | seed fixtures | WhatsApp/SMS/push/Zoho **mocked**; MailHog; AI free-tier key or stub; `OTP_DEV_BYPASS=000000` |
| staging | `https://staging.<domain>` | small VPS (2 vCPU/4 GB), same stack, own aaPanel | anonymised copy + test data | WhatsApp test number, Zoho test mailbox, sandbox keys, Firebase staging project |
| production | `https://app.<domain>` | VPS 8 vCPU/16 GB/200 GB NVMe, Ubuntu 24.04, India region, in ATOL's name | live | ATOL's live accounts |

Config precedence: process env (PM2 `env_file` -> `/srv/atol/shared/.env`) > `settings` table (admin-editable runtime settings) > code defaults. Secrets that admins paste in the portal are stored encrypted in `settings`.

## 2. `.env.example` (apps/api; keep in sync with the zod env schema)

```dotenv
# ===== Core =====
NODE_ENV=development                 # development | staging | production
APP_ENV=local                        # local | staging | production (labels, Sentry env)
TZ=Asia/Kolkata
PORT=3000
APP_BASE_URL=http://localhost:5173   # public web URL (used in links, CORS, OAuth redirects)
API_BASE_URL=http://localhost:3000   # public API origin (webhook URLs, signed file URLs)
CORS_ORIGINS=http://localhost:5173,app://atol   # comma list; add https://app.<domain>,https://staging.<domain>
LOG_LEVEL=debug                      # fatal|error|warn|info|debug
TRUST_PROXY=1                        # number of proxies in front (Nginx)
PROCESS_ROLE=api                     # api | worker (set by PM2 app)

# ===== Database / Redis =====
DATABASE_URL=postgresql://atol_app:CHANGE_ME@127.0.0.1:5432/atol?schema=public&connection_limit=15&pool_timeout=10
DATABASE_URL_RO=postgresql://atol_ro:CHANGE_ME@127.0.0.1:5432/atol?schema=public   # reporting/exports/analytics reads
SHADOW_DATABASE_URL=postgresql://atol_migrate:CHANGE_ME@127.0.0.1:5432/atol_shadow   # dev/CI only (prisma migrate dev)
REDIS_URL=redis://127.0.0.1:6379/0   # BullMQ + Socket.IO adapter (noeviction)
REDIS_CACHE_URL=redis://127.0.0.1:6379/1   # cache + throttler (allkeys-lru instance/db recommended)
BULL_PREFIX=atol                     # queue key prefix (atol-stg on staging)

# ===== Auth / crypto =====
JWT_ACCESS_TTL=15m
JWT_REFRESH_TTL_STAFF=30d
JWT_REFRESH_TTL_VENDOR=90d
JWT_PRIVATE_KEY_PATH=/srv/atol/shared/keys/jwt_private.pem   # RS256; or JWT_SECRET for HS256 in local
JWT_PUBLIC_KEY_PATH=/srv/atol/shared/keys/jwt_public.pem
JWT_KEY_ID=2026-12
JWT_SECRET=dev-only-change-me        # local only
SECRETS_ENC_KEY=base64-32-bytes      # AES-256-GCM key for tokens at rest; `openssl rand -base64 32`
SECRETS_ENC_KEY_ID=k1
TOKEN_HMAC_KEY=base64-32-bytes       # placement token check chars, quote-link HMAC, OTP HMAC
OTP_DEV_BYPASS=                      # e.g. 000000; MUST be empty outside local/staging
LOGIN_MAX_FAILURES=5
LOGIN_LOCK_MINUTES=15
BULL_BOARD_USER=admin                # Basic auth in front of /admin/queues (plus IP allow-list)
BULL_BOARD_PASS=CHANGE_ME

# ===== Storage =====
STORAGE_DRIVER=local                 # local | s3
STORAGE_LOCAL_ROOT=/data/files       # outside web root
STORAGE_SIGNED_URL_TTL_SEC=300
FILE_MAX_MB=15
EXCHANGE_ROOT=/data/exchange         # legacy file-based fallback (inbound/outbound/processed/rejected)
# STORAGE_S3_ENDPOINT= STORAGE_S3_BUCKET= STORAGE_S3_ACCESS_KEY= STORAGE_S3_SECRET_KEY=

# ===== WhatsApp (Meta Cloud API) =====
WHATSAPP_ENABLED=false               # false => mock provider
WHATSAPP_GRAPH_VERSION=v20.0
WHATSAPP_WABA_ID=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_ACCESS_TOKEN=               # system-user token (may instead be saved via admin UI)
WHATSAPP_APP_SECRET=                 # webhook signature
WHATSAPP_VERIFY_TOKEN=               # webhook handshake
WHATSAPP_FLOW_PRIVATE_KEY_PATH=/srv/atol/shared/keys/wa_flow_private.pem
WHATSAPP_FLOW_PRIVATE_KEY_PASSPHRASE=
WHATSAPP_RATE_PER_SEC=70

# ===== Zoho Mail =====
ZOHO_ENABLED=false
ZOHO_DC=in                           # in -> accounts.zoho.in / mail.zoho.in
ZOHO_CLIENT_ID=
ZOHO_CLIENT_SECRET=
ZOHO_REDIRECT_URI=http://localhost:3000/api/v1/email/accounts/oauth/callback
EMAIL_POLL_INTERVAL_SEC=90
EMAIL_FALLBACK_IMAP=false            # true => IMAP/SMTP provider for accounts configured so

# ===== SMS (MSG91) =====
SMS_ENABLED=false
MSG91_AUTH_KEY=
MSG91_SENDER_ID=ATOLTR
MSG91_DLT_ENTITY_ID=
MSG91_TEMPLATE_OTP_ID=
MSG91_TEMPLATE_ALERT_ID=
MSG91_WEBHOOK_SECRET=

# ===== Push (FCM / APNs via FCM) =====
PUSH_ENABLED=false
FIREBASE_SERVICE_ACCOUNT_PATH=/srv/atol/shared/keys/firebase-sa.json

# ===== AI =====
AI_ENABLED=false
AI_DEFAULT_PROVIDER=gemini           # gemini | openai | grok
AI_FALLBACK_PROVIDER=                # optional second provider
GEMINI_API_KEY=
GEMINI_MODEL=gemini-2.5-flash
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4.1-mini
XAI_API_KEY=
XAI_MODEL=grok-3-mini
AI_MONTHLY_BUDGET_PAISE=1000000      # default Rs 10,000; overridable in admin settings
AI_PRICE_TABLE_JSON={}               # per-model USD/INR price table or in settings.ai.prices

# ===== Maps / PIN =====
GOOGLE_MAPS_SERVER_KEY=              # Distance Matrix / Geocoding (IP restricted)
GOOGLE_MAPS_DAILY_CAP=500
PINCODE_DATASET_PATH=./prisma/seed/data/india-post-pincodes.csv

# ===== Legacy integration (Phase 3) =====
LEGACY_MODE=off                      # off | api | file
LEGACY_API_KEY_HASH=                 # sha256 of the key issued to the legacy provider
LEGACY_ALLOWED_IPS=                  # comma list
LEGACY_BASE_URL=                     # only if platform calls legacy

# ===== Observability =====
SENTRY_DSN=
SENTRY_TRACES_SAMPLE_RATE=0.05
METRICS_ENABLED=true
METRICS_TOKEN=CHANGE_ME              # bearer for /metrics (also IP restricted in Nginx)
GIT_SHA=dev                          # injected at deploy

# ===== Limits =====
THROTTLE_DEFAULT_PER_MIN=300
THROTTLE_LOGIN_PER_MIN=10
THROTTLE_OTP_PER_10MIN=3

# Feature phases (D-96)
LICENSED_PHASES=1                    # comma list of the phases enabled on this deployment (1, 2, 3)
```

`apps/web/.env.example`: `VITE_API_BASE_URL=/api/v1`, `VITE_SOCKET_URL=` (same origin), `VITE_SENTRY_DSN=`, `VITE_GOOGLE_MAPS_BROWSER_KEY=`, `VITE_APP_ENV=local`, `VITE_GIT_SHA=`. `apps/desktop/.env.example`: `DESKTOP_APP_URL=https://app.<domain>`, `DESKTOP_UPDATE_URL=https://app.<domain>/desktop`, `SENTRY_DSN=`. Mobile: `--dart-define-from-file=env/{flavor}.{env}.json` (`API_BASE_URL`, `SENTRY_DSN`, `ENV`, `WEB_BASE_URL`), Firebase `google-services.json` / `GoogleService-Info.plist` per flavor under `apps/mobile/android/app/src/{flavor}/` and `ios/config/{flavor}/` (not committed for production; injected in CI).

## 3. Local development

Prerequisites: Node 20 (`nvm`), pnpm 9 (`corepack enable`), Docker Desktop, Flutter 3.22+ (mobile only).

```yaml
# docker-compose.yml (repo root)
services:
  postgres:
    image: postgres:16
    environment:
      POSTGRES_USER: atol_app
      POSTGRES_PASSWORD: atol_dev
      POSTGRES_DB: atol
    ports: ["5432:5432"]
    volumes:
      - pgdata:/var/lib/postgresql/data
      - ./infra/docker/postgres-init.sql:/docker-entrypoint-initdb.d/01-init.sql   # extensions, atol_ro role, atol_shadow db
    command: ["postgres", "-c", "shared_preload_libraries=pg_stat_statements", "-c", "max_connections=200"]
    healthcheck: { test: ["CMD-SHELL", "pg_isready -U atol_app -d atol"], interval: 5s, retries: 10 }
  redis:
    image: redis:7
    command: ["redis-server", "--appendonly", "yes", "--maxmemory-policy", "noeviction"]
    ports: ["6379:6379"]
    volumes: [redisdata:/data]
    healthcheck: { test: ["CMD", "redis-cli", "ping"], interval: 5s, retries: 10 }
  mailhog:            # catches SMTP in dev (IMAP fallback tests)
    image: mailhog/mailhog
    ports: ["1025:1025", "8025:8025"]
volumes: { pgdata: {}, redisdata: {} }
```

```bash
cp apps/api/.env.example apps/api/.env && cp apps/web/.env.example apps/web/.env
docker compose up -d
pnpm install
pnpm --filter api prisma migrate dev          # creates schema + raw SQL migrations
pnpm --filter api db:seed                     # reference data, templates, pincodes (~19k rows), fixtures
pnpm dev                                      # turbo: api (:3000, runs the queue consumers in-process), web (:5173)
# optional, to test the split: WORKERS_ENABLED=false on the API, and in another terminal `pnpm --filter @atol/api build && node apps/api/dist/worker.js`
pnpm --filter api orval                       # regenerates typed web client after API changes
# mobile: cd apps/mobile && flutter pub get && dart run build_runner build && flutter run --flavor partner -t lib/main_partner.dart
```

Scripts: `pnpm test` (Jest unit), `pnpm test:e2e` (Supertest against Testcontainers), `pnpm lint`, `pnpm typecheck`, `pnpm i18n:check`, `pnpm openapi:export`, `pnpm db:reset`. Webhook testing locally: `cloudflared`/`ngrok` tunnel to `localhost:3000` for the Meta test number, or `pnpm sim:whatsapp` (replays recorded payloads with valid HMAC).

## 4. Production on aaPanel - step by step

1. **Provision**: Ubuntu 24.04 LTS, India region, 8 vCPU / 16 GB / 200 GB NVMe (prod); 2 vCPU / 4 GB (staging). Domain A records `app.<domain>`, `staging.<domain>` to the VPS.
2. **Harden** (as root, once): `adduser deploy` + sudo; copy SSH key; `/etc/ssh/sshd_config`: `PermitRootLogin no`, `PasswordAuthentication no`; `timedatectl set-timezone Asia/Kolkata`; 4 GB swap; `ufw default deny incoming; ufw allow 22,80,443; ufw allow from <office-ip> to any port <aapanel-port>`; `apt install fail2ban unattended-upgrades`; enable unattended security upgrades; set `vm.overcommit_memory=1` (Redis), disable transparent hugepages.
3. **Install aaPanel** (official script), change panel port, enable panel SSL, bind to office IPs, enable 2FA, set a strong admin path. From the **App Store** install: Nginx (latest stable), PostgreSQL 16 (aaPanel plugin "PostgreSQL manager"; if unavailable install from PGDG apt), Redis 7, PM2 manager with Node 20 (set default Node 20 via the "Node version manager").
4. **PostgreSQL**: create database `atol` owner `atol_app`; roles `atol_app` (DML), `atol_ro` (SELECT), `atol_migrate` (DDL, used only in deploy). `postgresql.conf` for 16 GB host: `shared_buffers=4GB`, `effective_cache_size=10GB`, `work_mem=32MB`, `maintenance_work_mem=512MB`, `max_connections=150`, `wal_level=replica`, `archive_mode=on` + `archive_command` (phase 2 PITR), `shared_preload_libraries='pg_stat_statements'`, `log_min_duration_statement=500`, `random_page_cost=1.1`, `timezone='Asia/Kolkata'`. `pg_hba.conf`: local + 127.0.0.1 only. `CREATE EXTENSION pg_trgm, pgcrypto, pg_stat_statements;`
5. **Redis**: bind `127.0.0.1`, `requirepass`, `appendonly yes`, `appendfsync everysec`, `maxmemory 2gb`, `maxmemory-policy noeviction` (queue Redis). Cache and throttler use a **second Redis instance on port 6380** with `allkeys-lru` (aaPanel multi-instance or a systemd unit) so eviction can never drop jobs.
6. **Directories**: `sudo mkdir -p /srv/atol/{releases,shared/keys} /data/{files,backups/{db,files,config,archive},logs,exchange/{inbound,outbound,processed,rejected}}; chown -R deploy:deploy /srv/atol /data; chmod 700 /srv/atol/shared/keys`. Place `.env` at `/srv/atol/shared/.env` (`chmod 600`). Generate keys: `openssl genpkey -algorithm RSA -out jwt_private.pem -pkeyopt rsa_keygen_bits:2048`, `openssl rsa -pubout`, `openssl rand -base64 32` for symmetric keys.
7. **Sites (aaPanel > Website)**: create `app.<domain>` as a static site with root `/srv/atol/current/apps/web/dist`; apply the Nginx config from section 6 in the site's Config editor; request **Let's Encrypt** certificate (File verification), enable Force HTTPS. Repeat for `staging.<domain>` on the staging VPS. aaPanel renews certificates automatically; add a cron check (section 9).
8. **First release**: from CI (or `scripts/deploy.sh` run by `deploy`) upload build to `/srv/atol/releases/<sha>`, run `pnpm prisma migrate deploy` with the `atol_migrate` URL, run `db:seed:reference` (idempotent), switch `current`, `pm2 start ecosystem.config.js --env production`, `pm2 save`, `pm2 startup systemd -u deploy --hp /home/deploy`, install `pm2-logrotate` (`max_size 20M`, `retain 14`, `compress true`).
9. **Cron (aaPanel > Cron or `crontab -u deploy`)**: backups, cert check, disk alerts (section 8-9).
10. **Monitoring**: Uptime Kuma on the staging VPS (checks `https://app.<domain>/api/v1/health`, WebSocket, webhook GET, certificate expiry, a synthetic quote-link GET); Sentry DSNs in env; aaPanel monitor enabled; optional `node-exporter` + Prometheus/Grafana (doc 12).
11. **Third-party callbacks**: Meta webhook URL + verify token; Zoho OAuth redirect URI; MSG91 DLR URL; Firebase keys; Google Maps key restrictions; legacy IP allow-list.
12. **Smoke test** (`pnpm smoke --base https://app.<domain>`): health, login, create enquiry on a test branch, webhook handshake, queue round-trip, socket echo, backup dry run.

## 5. PM2 ecosystem

The real file is `infra/pm2/ecosystem.config.js` (two apps, both cluster mode, env file read with `node --env-file`, logs under `/data/logs/pm2`). Summary:

| PM2 app | Script | Instances (prod / staging) | Env set by PM2 | `kill_timeout` |
|---|---|---|---|---|
| `atol-api` | `dist/main.js` | 4 / 2 | `PROCESS_ROLE=api`, `WORKERS_ENABLED=false`, `PORT=3000` | 15 s, `wait_ready` (the app sends `process.send('ready')` once it listens) |
| `atol-worker` | `dist/worker.js` (there is no `main.worker.js`) | 2 / 1 | `PROCESS_ROLE=worker` | 30 s, lets BullMQ finish active jobs |

Which process runs which background job (code: `apps/api/src/worker.module.ts`; the switch is `workersEnabled()` in `modules/messaging/messaging.worker.ts`):

| Queue / job | Runs in | Notes |
|---|---|---|
| `messaging` consumer (outbound WhatsApp, push, SMS, email delivery) | worker | |
| `webhooks` consumer (`WebhookProcessor`: WhatsApp statuses, inbound messages, template and quality events) | worker | the API only verifies the signature, stores the event and enqueues it; realtime hints from the worker reach clients through a headless Socket.IO emitter on the Redis adapter |
| `analytics` consumer + 15-minute materialized-view refresh scheduler | worker | |
| `analytics-jobs` consumer + nightly scores (02:00 IST), trend check (02:30 IST) and every scheduled report (one job scheduler per schedule) | worker | |
| `timers` consumer (escalation, reminders, sweepers: `task-sweep`, `email-tick`, `docs-expiry-tick`, `renewal-tick`, `legacy-tick`) | **API** | handlers are registered by the request-path services, so this consumer stays in `atol-api` until those handlers move; the worker deliberately does not consume it |

`WORKERS_ENABLED` is empty by default: on outside production (so `pnpm dev`, which starts only the API, and the e2e suite run every consumer in the one API process) and off in production. Never set it to true on the API while `atol-worker` runs.

Notes: the worker app registers job schedulers idempotently at boot (several worker instances are safe); only the processors are scaled. Sockets in cluster mode rely on the Redis adapter; WebSocket transport only (no sticky sessions needed). `pm2 reload` gives zero-downtime reloads for the cluster app; migrations must therefore be **backward compatible** (expand/contract). Procedures: `docs/runbooks/`.

## 6. Nginx (per site)

```nginx
# aaPanel > Nginx > nginx.conf, inside http { }  (global zones)
limit_req_zone $binary_remote_addr zone=api_ip:10m   rate=20r/s;
limit_req_zone $binary_remote_addr zone=login_ip:10m rate=10r/m;
limit_req_zone $binary_remote_addr zone=hook_ip:10m  rate=600r/m;
limit_conn_zone $binary_remote_addr zone=conn_ip:10m;
map $http_upgrade $connection_upgrade { default upgrade; '' close; }
upstream atol_api { server 127.0.0.1:3000; keepalive 64; }

# site config for app.<domain> (aaPanel keeps ssl directives managed by the panel)
server {
  listen 443 ssl http2;
  server_name app.<domain>;
  # ssl_certificate / ssl_certificate_key managed by aaPanel (Let's Encrypt)
  ssl_protocols TLSv1.2 TLSv1.3;
  ssl_session_cache shared:SSL:20m;
  add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
  add_header X-Content-Type-Options nosniff always;
  add_header X-Frame-Options DENY always;
  add_header Referrer-Policy strict-origin-when-cross-origin always;
  add_header Content-Security-Policy "default-src 'self'; img-src 'self' data: https://maps.gstatic.com https://maps.googleapis.com; script-src 'self' https://maps.googleapis.com; style-src 'self' 'unsafe-inline'; connect-src 'self' wss://app.<domain> https://*.sentry.io https://maps.googleapis.com; font-src 'self' data:; frame-ancestors 'none'" always;

  root /srv/atol/current/apps/web/dist;
  index index.html;
  client_max_body_size 20m;
  gzip on; gzip_types text/css application/javascript application/json image/svg+xml; gzip_min_length 1024;

  location / { try_files $uri /index.html; }
  location /assets/ { expires 1y; add_header Cache-Control "public, immutable"; }
  location = /index.html { add_header Cache-Control "no-store"; }

  location /api/ {
    limit_req zone=api_ip burst=60 nodelay;
    limit_conn conn_ip 40;
    proxy_pass http://atol_api;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 60s;
  }
  location ~ ^/api/v1/auth/(login|otp|password) {           # stricter on credential endpoints
    limit_req zone=login_ip burst=10 nodelay;
    proxy_pass http://atol_api; proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme;
  }
  location /api/v1/webhooks/ {                              # raw body must be untouched
    limit_req zone=hook_ip burst=200 nodelay;
    proxy_pass http://atol_api; proxy_request_buffering on;
    proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme;
  }
  location /socket.io/ {
    proxy_pass http://atol_api;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_read_timeout 120s; proxy_send_timeout 120s;
  }
  location /admin/queues { allow <office-ip>; deny all; proxy_pass http://atol_api; proxy_set_header Host $host; }
  location = /metrics { allow 127.0.0.1; deny all; proxy_pass http://atol_api; }
  location /desktop/ { alias /srv/atol/desktop-updates/; expires -1; }   # electron-updater latest.yml + installers
  location = /api/docs { return 404; }                                    # Swagger only on staging/local
}
server { listen 80; server_name app.<domain>; return 301 https://$host$request_uri; }
```

SSL: aaPanel Let's Encrypt (File or DNS verification), auto-renew 30 days before expiry; Uptime Kuma alerts at 14 days; HSTS after first successful full-site test. Staging copy uses `server_name staging.<domain>`, allows `/api/docs`, and adds `satisfy any; auth_basic` (aaPanel "password access") plus `X-Robots-Tag noindex`.

## 7. CI/CD (GitHub Actions)

| Workflow | Trigger | Steps |
|---|---|---|
| `ci.yml` | PR, push | pnpm install (cached), lint, typecheck, `i18n:check`, `prisma validate`, unit tests, e2e (Postgres/Redis service containers), OpenAPI export + `oasdiff` breaking-change check, orval regeneration diff must be empty, build all, `pnpm audit --prod --audit-level=high`, gitleaks; Flutter: `analyze`, `test`, build runner diff check |
| `deploy-staging.yml` | push to `develop` | build api/web, rsync to staging `/srv/atol/releases/$SHA`, `deploy.sh`, smoke test, Slack/WhatsApp notify |
| `deploy-prod.yml` | tag `vX.Y.Z` on `main` + manual approval (GitHub environment) | same as staging against prod; keeps last 5 releases |
| `desktop-release.yml` | tag `desktop-vX.Y.Z` | Windows runner builds NSIS installer, signs (OV cert in secrets), uploads installer + `latest.yml` to `/srv/atol/desktop-updates/` |
| `mobile-release.yml` | tag `mobile-vX.Y.Z` | Flutter AAB per flavor (Linux), IPA (macOS runner), fastlane upload to Play internal / TestFlight |
| `dependabot` | weekly | npm, pub, actions |

## 8. Release, migration and rollback

```bash
# /srv/atol/scripts/deploy.sh <sha>   (run as deploy)
set -euo pipefail
SHA=$1; REL=/srv/atol/releases/$SHA; CUR=/srv/atol/current
ln -sfn /srv/atol/shared/.env $REL/apps/api/.env
cd $REL/apps/api
# 1) backup point right before migrating
/srv/atol/scripts/backup-db.sh pre-deploy-$SHA
# 2) forward-only, backward-compatible migration (expand/contract)
DATABASE_URL="$MIGRATE_DATABASE_URL" npx prisma migrate deploy
node dist/scripts/raw-sql-check.js          # asserts partitions, MVs, partial indexes exist
# 3) switch + zero-downtime reload
PREV=$(readlink -f $CUR || true)
echo "$PREV" > /srv/atol/shared/previous_release
ln -sfn $REL $CUR
pm2 reload /srv/atol/current/infra/pm2/ecosystem.config.js --update-env
# 4) health gate
for i in $(seq 1 30); do curl -fsS http://127.0.0.1:3000/api/v1/health && ok=1 && break; sleep 2; done
if [ -z "${ok:-}" ]; then /srv/atol/scripts/rollback.sh; exit 1; fi
find /srv/atol/releases -maxdepth 1 -mindepth 1 -type d | sort -r | tail -n +6 | xargs -r rm -rf   # keep 5
```

```bash
# /srv/atol/scripts/rollback.sh
set -euo pipefail
PREV=$(cat /srv/atol/shared/previous_release)
ln -sfn "$PREV" /srv/atol/current
pm2 reload /srv/atol/current/infra/pm2/ecosystem.config.js --update-env
curl -fsS http://127.0.0.1:3000/api/v1/health
# DB: migrations are expand/contract so the previous code runs against the new schema.
# If a migration must be undone: restore the pre-deploy dump (see Disaster recovery) only after approval.
```

Rules: (1) migrations are forward-only and backward compatible for one release (add columns nullable/with defaults, backfill in job, switch code, drop in a later release); (2) every release has a version in `/api/v1/version` and Sentry release; (3) feature flags (`feature_flags`) hide incomplete work; (4) mobile/desktop minimum versions are enforced with `settings.app.minVersion.*`; (5) releases are deployed Tue-Thu before 16:00 IST, not during peak placement hours; (6) hotfix = branch from tag, same pipeline.

## 9. Backups (local only; ADR-008)

Targets: RPO 24 h (1 h once WAL archiving is enabled in Phase 2), RTO 4 h. Files: `/data/backups/{db,files,config,archive}`, status written to `/data/backups/status.json`.

```bash
#!/usr/bin/env bash
# /srv/atol/scripts/backup-db.sh [label]     cron: 30 1 * * *  (01:30 IST)
set -euo pipefail
LABEL=${1:-nightly}; TS=$(date +%F_%H%M); D=/data/backups/db; mkdir -p $D
FILE=$D/atol_${LABEL}_${TS}.dump
PGPASSFILE=/home/deploy/.pgpass pg_dump -h 127.0.0.1 -U atol_app -Fc -Z6 atol -f "$FILE"
pg_restore --list "$FILE" > /dev/null                                   # integrity check
gpg --batch --yes --trust-model always -r backup@splicity.example -o "$FILE.gpg" -e "$FILE" && rm -f "$FILE"
sha256sum "$FILE.gpg" > "$FILE.gpg.sha256"
# retention: 30 dailies, 12 monthlies (copy of the 1st-of-month dump)
[ "$(date +%d)" = "01" ] && cp "$FILE.gpg" "$D/monthly_$(date +%Y-%m).dump.gpg"
find $D -name 'atol_nightly_*.gpg' -mtime +30 -delete
find $D -name 'monthly_*.gpg' -mtime +366 -delete
find $D -name 'atol_pre-deploy-*' -mtime +14 -delete
/srv/atol/scripts/status.sh db ok "$FILE.gpg"
```

```bash
#!/usr/bin/env bash
# /srv/atol/scripts/backup-files.sh        cron: 15 2 * * *
set -euo pipefail
SRC=/data/files/; DST=/data/backups/files; TS=$(date +%F); mkdir -p $DST
LATEST=$(ls -1d $DST/20* 2>/dev/null | tail -1 || true)
rsync -a --delete ${LATEST:+--link-dest="$LATEST"} "$SRC" "$DST/$TS/"       # hard-link snapshots: cheap incrementals
find $DST -maxdepth 1 -type d -name '20*' -mtime +30 -exec rm -rf {} +
/srv/atol/scripts/status.sh files ok "$DST/$TS"
```

```bash
#!/usr/bin/env bash
# /srv/atol/scripts/backup-config.sh       cron: 45 2 * * 0  (weekly) + after changes
tar czf /data/backups/config/config_$(date +%F).tgz /srv/atol/shared/.env /srv/atol/shared/keys \
  /www/server/panel/vhost /www/server/nginx/conf /srv/atol/current/infra /etc/postgresql 2>/dev/null
gpg --batch --yes -r backup@splicity.example -e /data/backups/config/config_$(date +%F).tgz && rm -f /data/backups/config/config_$(date +%F).tgz
```

```bash
#!/usr/bin/env bash
# /srv/atol/scripts/status.sh <kind> <ok|fail> <detail>   -> merges into status.json; on fail, calls the admin alert endpoint
jq --arg k "$1" --arg s "$2" --arg d "$3" --arg t "$(date -Is)" '.[$k]={status:$s,detail:$d,at:$t}' \
   /data/backups/status.json 2>/dev/null > /tmp/status.json || echo "{\"$1\":{\"status\":\"$2\",\"detail\":\"$3\",\"at\":\"$(date -Is)\"}}" > /tmp/status.json
mv /tmp/status.json /data/backups/status.json
[ "$2" = "fail" ] && curl -fsS -X POST -H "X-Api-Key: $ALERT_KEY" -d "{\"text\":\"BACKUP $1 FAILED: $3\"}" http://127.0.0.1:3000/api/v1/internal/alerts || true
```

Second copies: (a) nightly `rsync -a /data/backups/ /mnt/disk2/atol-backups/` to a second disk (cron 03:30); (b) ATOL office NAS **pulls** over SSH with a restricted key (`rrsync` read-only): `rsync -a -e ssh deploy-backup@vps:/data/backups/ /nas/atol/` - the server holds no credentials to the NAS. The `maintenance.backup-status` job reads `status.json`, alerts on failure/staleness (> 26 h) and sends the weekly "all good" digest. **Quarterly restore test** on staging per the runbook in doc 12 (`docs/runbooks/restore.md`). The gpg private key is held offline by ATOL and the Splicity lead; losing it makes backups unreadable, so a sealed copy is kept by ATOL management.

Cron summary:

| Time (IST) | Job |
|---|---|
| 01:30 daily | `backup-db.sh` |
| 02:15 daily | `backup-files.sh` |
| 02:45 Sun | `backup-config.sh` |
| 03:30 daily | second-disk rsync |
| 06:00 daily | `certcheck.sh` (openssl expiry < 21 days -> alert) |
| every 15 min | `df` check: disk > 80 % alert |
| 07:00 daily | `maintenance.backup-status` (BullMQ scheduler, not cron) |

## 10. Operational checklists

* **Go-live**: DNS/SSL, `.env` complete (no `OTP_DEV_BYPASS`), WhatsApp templates approved, DLT approved, Firebase keys, Zoho consent (Q-25/26), backups verified by a restore on staging, Sentry/Uptime Kuma alerts to on-call phone, load test passed (k6), admin accounts with 2FA, `/api/docs` returns 404, Bull Board IP-restricted, rollback rehearsed.
* **Monthly**: apply OS/aaPanel security updates in the maintenance window, `pnpm audit`, rotate temp credentials, review disk growth and `pg_stat_statements` top queries, test one backup restore file.
* **Quarterly**: full restore drill; rotate API keys of integrations; review user/role list with ATOL.
