# Deploy on a Plesk server (UAT: atolsoftware.splicity-dynamics.com)

Who: developer. This is the Plesk version of [deploy.md](deploy.md): same scripts, same health check and automatic rollback, with every folder inside the site's webspace.

Values used below (change them if yours differ):

| Name | Value |
| --- | --- |
| Site folder (`SITE`) | `/var/www/vhosts/splicity-dynamics.com/atolsoftware.splicity-dynamics.com` |
| System user | `splicity-dynamics` (home `/var/www/vhosts/splicity-dynamics.com`) |
| Database | `admin_atolsoftwaredb`, user `atolsoftwareuser`, `localhost:5432` |
| API port | `3107` (any free local port; check with `ss -ltn \| grep 3107`) |

Layout the scripts create:

```
SITE/source                  Plesk Git deploys the repository here (never the document root: it holds the source)
SITE/atol/releases/<id>      one folder per deploy, last 3 kept
SITE/atol/current            symlink to the live release
SITE/atol/shared/.env        settings and secrets (chmod 600), with keys/, uploads/, exchange/
SITE/atol/backups, logs      database backups, PM2 and deploy logs
Document root                atolsoftware.splicity-dynamics.com/atol/current/apps/web/dist
```

## 1. One-time server setup (root SSH)

1. **Redis** (needed for queues, timers, live updates). If `redis-cli ping` does not answer `PONG`:
   `apt install redis-server`, then in `/etc/redis/redis.conf` set `bind 127.0.0.1`, `requirepass <REDIS_PASSWORD>`, `maxmemory-policy noeviction`, and `systemctl restart redis-server`. If other sites already use Redis, ATOL takes databases 4 and 5 and its own key prefix, so they do not collide.
2. **Database extensions** (the migrations need them; a database owner may not be allowed to create them):
   `sudo -u postgres psql -d admin_atolsoftwaredb -c 'CREATE EXTENSION IF NOT EXISTS pg_trgm; CREATE EXTENSION IF NOT EXISTS pgcrypto;'`
   Also check `psql --version` is 13 or newer, and that `pg_dump` is installed (`which pg_dump`); the deploy takes a backup with it before migrating.
3. **PM2 starts after a reboot:** `env PATH=$PATH:$(dirname $(which node)) pm2 startup systemd -u splicity-dynamics --hp /var/www/vhosts/splicity-dynamics.com`. Run this again as the site user after the first deploy, then run `pm2 save`.
4. **Node:** the server has Node 24. CI tests on Node 22 (`.nvmrc`), and the app supports 22 or newer. If Plesk's Node.js extension offers 22, prefer it; otherwise 24 is fine.

## 2. Tools for the site user (SSH as `splicity-dynamics`)

```bash
corepack enable --install-directory ~/.local/bin      # pnpm, at the version pinned in package.json
echo 'export PATH="$HOME/.local/bin:'"$(dirname "$(which node)")"':$(dirname "$(which pm2)"):$PATH"' >> ~/.profile
. ~/.profile && pnpm -v && pm2 -v && node -v
```

The PATH line goes in `~/.profile` so the Plesk post-deployment action (a login shell, `bash -l`) finds node, pnpm and pm2.

## 3. Folders, keys and the settings file

```bash
SITE=/var/www/vhosts/splicity-dynamics.com/atolsoftware.splicity-dynamics.com
mkdir -p $SITE/atol/{shared/keys,shared/uploads,shared/exchange,backups,logs}
chmod 700 $SITE/atol/shared $SITE/atol/shared/keys
openssl genrsa -out $SITE/atol/shared/keys/jwt_private.pem 2048
openssl rsa -in $SITE/atol/shared/keys/jwt_private.pem -pubout -out $SITE/atol/shared/keys/jwt_public.pem
chmod 600 $SITE/atol/shared/keys/*.pem
openssl rand -base64 32   # run 3 times: SECRETS_ENC_KEY, TOKEN_HMAC_KEY, BULL_BOARD_PASS
openssl rand -hex 32      # METRICS_TOKEN
nano $SITE/atol/shared/.env && chmod 600 $SITE/atol/shared/.env
```

`.env` (every other setting keeps its default from `apps/api/.env.example`; URL-encode special characters in passwords, for example `@` becomes `%40`):

```dotenv
NODE_ENV=production
APP_ENV=staging
TZ=Asia/Kolkata
PORT=3107
APP_BASE_URL=https://atolsoftware.splicity-dynamics.com
API_BASE_URL=https://atolsoftware.splicity-dynamics.com
CORS_ORIGINS=https://atolsoftware.splicity-dynamics.com,app://atol
LOG_LEVEL=info
TRUST_PROXY=1

DATABASE_URL=postgresql://atolsoftwareuser:<DB_PASSWORD>@127.0.0.1:5432/admin_atolsoftwaredb?schema=public&connection_limit=10&pool_timeout=10
DATABASE_URL_RO=postgresql://atolsoftwareuser:<DB_PASSWORD>@127.0.0.1:5432/admin_atolsoftwaredb?schema=public
REDIS_URL=redis://:<REDIS_PASSWORD>@127.0.0.1:6379/4
REDIS_CACHE_URL=redis://:<REDIS_PASSWORD>@127.0.0.1:6379/5
BULL_PREFIX=atol-uat

JWT_PRIVATE_KEY_PATH=/var/www/vhosts/splicity-dynamics.com/atolsoftware.splicity-dynamics.com/atol/shared/keys/jwt_private.pem
JWT_PUBLIC_KEY_PATH=/var/www/vhosts/splicity-dynamics.com/atolsoftware.splicity-dynamics.com/atol/shared/keys/jwt_public.pem
JWT_KEY_ID=uat-2026-12
SECRETS_ENC_KEY=<openssl rand -base64 32>
SECRETS_ENC_KEY_ID=k1
TOKEN_HMAC_KEY=<openssl rand -base64 32>
OTP_DEV_BYPASS=
METRICS_TOKEN=<openssl rand -hex 32>
BULL_BOARD_USER=atol-ops
BULL_BOARD_PASS=<openssl rand -base64 32>

STORAGE_DRIVER=local
STORAGE_LOCAL_ROOT=/var/www/vhosts/splicity-dynamics.com/atolsoftware.splicity-dynamics.com/atol/shared/uploads
EXCHANGE_ROOT=/var/www/vhosts/splicity-dynamics.com/atolsoftware.splicity-dynamics.com/atol/shared/exchange
LICENSED_PHASES=1

# Integrations stay off until their accounts exist (each has its block in .env.example).
# They can also be switched on, filled in and tested later in Administration > Integrations (D-114): a value saved there
# is encrypted in the database and wins over the value here, so this file only needs the core settings.
WHATSAPP_ENABLED=false
ZOHO_ENABLED=false
SMS_ENABLED=false
GOOGLE_MAPS_ENABLED=false
PUSH_ENABLED=false
AI_ENABLED=false
```

Optional, readable error reports: add these lines to the same settings file (or export them for the deploy). When `SENTRY_AUTH_TOKEN`, `SENTRY_ORG` and the project name are set, the deploy uploads the API and web source maps to Sentry after the build, then deletes the web `.map` files so they are never served. Leave them out and nothing changes.

```
SENTRY_AUTH_TOKEN=      # organisation token with release and source map upload rights (keep secret)
SENTRY_ORG=             # organisation slug
SENTRY_PROJECT_API=     # project slug for the API (release = the deploy's git sha)
SENTRY_PROJECT_WEB=     # project slug for the web app (release = atol-web@<git sha>)
SENTRY_PROJECT_MOBILE=  # used by infra/scripts/mobile-upload-symbols.sh, see mobile-release.md
SENTRY_PROJECT_DESKTOP= # reserved for desktop symbol upload (not run by the deploy)
```

The web bundle gets `VITE_APP_VERSION` (the release id) and `VITE_APP_ENV` (`APP_ENV`) from deploy.sh when it builds on the server. If CI builds the artifact instead, CI must set `VITE_APP_VERSION` to the same sha, or the uploaded maps will not match. The uploader is `@sentry/cli` (version pinned in deploy.sh, override with `SENTRY_CLI_VERSION`), fetched with npx; a failed upload only logs a warning.

Uploads and exchange paths must be absolute: a relative path would sit inside a release folder and disappear on the next deploy. The API refuses to start with a missing or weak value, and the error names the setting.

## 4. Plesk Git

Websites & Domains, then atolsoftware.splicity-dynamics.com, then Git, then the repository settings:

1. **Repository:** `git@github.com:vishal0573/atol-platform.git`. Plesk shows an SSH public key: add it in GitHub under the repository's Settings, Deploy keys, read-only.
2. **Webhook:** copy Plesk's Webhook URL into GitHub under Settings, Webhooks: event "Just the push event", active.
3. **Repository branch:** `main`. **Deployment mode:** Automatic.
4. **Deployment directory:** `/atolsoftware.splicity-dynamics.com/source`. Not the site root: whatever sits in the document root is public.
5. **Enable post deployment actions**, with this one line:

```bash
cd /var/www/vhosts/splicity-dynamics.com/atolsoftware.splicity-dynamics.com/source && nohup bash -lc 'bash infra/scripts/plesk-deploy.sh' >> ../atol/logs/deploy.log 2>&1 &
```

The build takes a few minutes, so it runs in the background and Plesk does not wait for it. Follow it with `tail -f $SITE/atol/logs/deploy.log`. Only one deploy runs at a time. If you push while one is running, the push is queued ("a deploy is already running: this push will be deployed when it finishes") and deployed automatically when the running one ends. A commit that is already live is skipped; `ATOL_FORCE=1 bash infra/scripts/plesk-deploy.sh` deploys it again on purpose.

## 5. First deploy

1. In Plesk Git press **Deploy now**, then watch `deploy.log`. It ends with `deployed <id> in <n>s`. On failure it names the step; a failed health check rolls back by itself, and a first deploy has nothing to roll back to.
2. Load reference data (roles, permissions, levels, zones, masters). With `NODE_ENV=production` no demo users are created. Then create the first administrator:

```bash
cd $SITE/atol/current/apps/api
pnpm db:seed
ADMIN_NAME="<name>" ADMIN_EMAIL="<email>" ADMIN_MOBILE="91XXXXXXXXXX" pnpm db:create-admin
```

   The script asks for the password twice (shown as `*`): at least 10 characters with an upper case letter, a lower case letter and a digit.

   `db:create-admin` runs only while no administrator exists. Further administrators, MD and Directors are added in the app.
3. `pm2 save` so PM2 restores both apps after a reboot (step 1.3).

## 6. Plesk domain settings

1. **Hosting & DNS, then Hosting settings:** Document root `atolsoftware.splicity-dynamics.com/atol/current/apps/web/dist`. Set it after the first deploy, when the folder exists. PHP can be switched off.
2. **SSL/TLS Certificates:** issue a Let's Encrypt certificate and turn on "Redirect from HTTP to HTTPS".
3. **Apache & nginx Settings, then Additional nginx directives:**

```nginx
location ^~ /api/ {
    proxy_pass http://127.0.0.1:3107;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 120s;
    client_max_body_size 30m;
}
location ^~ /socket.io/ {
    proxy_pass http://127.0.0.1:3107;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 600s;
}
location ~* \.map$ {
    return 404;
}
location ~* ^/assets/ {
    expires 1y;
    add_header Cache-Control "public, immutable";
    add_header Content-Security-Policy "default-src 'self'; script-src 'self' https://*.googleapis.com https://*.gstatic.com https://*.google.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://*.googleapis.com https://*.google.com https://*.gstatic.com https://*.ingest.sentry.io https://*.ingest.de.sentry.io; frame-src https://*.google.com; worker-src 'self' blob:; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'" always;
    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()" always;
    add_header X-Robots-Tag "noindex, nofollow" always;
    try_files $uri =404;
}
location / {
    add_header Cache-Control "no-cache";
    add_header Content-Security-Policy "default-src 'self'; script-src 'self' https://*.googleapis.com https://*.gstatic.com https://*.google.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob: https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://*.googleapis.com https://*.google.com https://*.gstatic.com https://*.ingest.sentry.io https://*.ingest.de.sentry.io; frame-src https://*.google.com; worker-src 'self' blob:; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'" always;
    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()" always;
    add_header X-Robots-Tag "noindex, nofollow" always;
    try_files $uri $uri/ /index.html;
}
```

   The last block serves the web app's pages (client routes such as `/requirements` fall back to `index.html`). The security headers are repeated in both page blocks on purpose: nginx drops inherited `add_header` lines in any block that sets its own. They are the same set the web build is tested with (`apps/web/vite.config.ts`). `client_max_body_size` is above the largest upload the API accepts (26 MB). Source maps (`*.map`) are never served. `/metrics` is deliberately not proxied: it stays on the server.

## 7. Backups (Plesk Scheduled Tasks)

Add a "Run a command" task, daily at 01:30:

```bash
ATOL_ROOT=/var/www/vhosts/splicity-dynamics.com/atolsoftware.splicity-dynamics.com/atol ATOL_BACKUP_DIR=/var/www/vhosts/splicity-dynamics.com/atolsoftware.splicity-dynamics.com/atol/backups bash /var/www/vhosts/splicity-dynamics.com/atolsoftware.splicity-dynamics.com/atol/current/infra/scripts/backup.sh nightly
```

Restore is in [backup-and-restore.md](backup-and-restore.md).

## 8. Check it works

```bash
curl -fsS http://127.0.0.1:3107/api/v1/health      # status ok, database and redis up
curl -fsS http://127.0.0.1:3107/api/v1/version     # gitSha = the release id in deploy.log
pm2 status                                          # atol-api and atol-worker online, restarts not climbing
pm2 logs atol-worker --lines 50                     # "worker started"
```

Then open https://atolsoftware.splicity-dynamics.com, sign in as the administrator, and run the [smoke tests](smoke-tests.md).

## Every later release

Push to `main`. Plesk pulls it, the post-deployment action builds a new release, backs up, migrates, switches and reloads with no downtime, and rolls back by itself when the new release is unhealthy. Manual rollback: [rollback.md](rollback.md), with the same settings the wrapper uses:
`ATOL_ROOT=$SITE/atol ATOL_ENV_FILE=$SITE/atol/shared/.env ATOL_LOG_DIR=$SITE/atol/logs ATOL_API_PORT=3107 bash $SITE/atol/current/infra/scripts/rollback.sh <previous release folder>`.
