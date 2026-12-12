// PM2 apps for the ATOL VPS (ADR-007, doc 07 section 5). Start: `pm2 start infra/pm2/ecosystem.config.js`.
// Release layout: /srv/atol/current -> /srv/atol/releases/<sha>; shared env file /srv/atol/shared/.env (mode 600).
// Values come from the environment of the deploy user; defaults below match doc 07.
//   ATOL_API_INSTANCES   API cluster size (4 on production, 2 on staging)
//   ATOL_WORKER_INSTANCES worker cluster size (2 on production, 1 on staging)
//   ATOL_ENV_FILE        env file read with `node --env-file` (does not override variables set below)
//   ATOL_LOG_DIR         PM2 log directory
//   ATOL_API_PORT        local port of the API (default 3000; pick a free one on a shared server)
const root = process.env.ATOL_ROOT || '/srv/atol/current';
const envFile = process.env.ATOL_ENV_FILE || '/srv/atol/shared/.env';
const logDir = process.env.ATOL_LOG_DIR || '/data/logs/pm2';

// Release id and build time are set by deploy.sh / rollback.sh (export_release_info). They are declared here because
// `pm2 reload --update-env` only refreshes what the app's env block names: without this a reloaded API keeps reporting
// the first release's id on /api/v1/version and the deploy health check never sees the new release.
const release = {
  GIT_SHA: process.env.GIT_SHA || 'unknown',
  BUILD_TIME: process.env.BUILD_TIME || '',
};

const common = {
  cwd: `${root}/apps/api`,
  interpreter: 'node',
  node_args: `--enable-source-maps --env-file=${envFile}`,
  time: true,
  merge_logs: true,
  autorestart: true,
  // Crash loop (e.g. database or Redis down at start): restart after 1 s, doubling up to ~15 s, back to 1 s once the
  // process has stayed up 30 s. max_restarts counts only restarts of a process that died before min_uptime; with the
  // backoff cap, 1000 of them is hours of retrying, so the app is not left permanently "errored" by a long outage.
  exp_backoff_restart_delay: 1000,
  min_uptime: '30s',
  max_restarts: 1000,
  exec_mode: 'cluster',
};

module.exports = {
  apps: [
    {
      ...common,
      name: 'atol-api',
      script: 'dist/main.js',
      instances: Number(process.env.ATOL_API_INSTANCES || 4),
      max_memory_restart: '900M',
      kill_timeout: 15000, // let in-flight requests finish
      listen_timeout: 20000,
      wait_ready: true, // src/main.ts sends process.send('ready') once the server listens
      out_file: `${logDir}/api-out.log`,
      error_file: `${logDir}/api-err.log`,
      // WORKERS_ENABLED=false: the API serves HTTP and the `timers` consumer only; every other queue consumer and job
      // scheduler runs in atol-worker. Setting it to true here would run those jobs in both processes.
      env: {
        ...release,
        NODE_ENV: 'production',
        PROCESS_ROLE: 'api',
        PORT: Number(process.env.ATOL_API_PORT || 3000),
        WORKERS_ENABLED: 'false',
      },
    },
    {
      ...common,
      name: 'atol-worker',
      script: 'dist/worker.js', // there is no dist/main.worker.js
      instances: Number(process.env.ATOL_WORKER_INSTANCES || 2),
      max_memory_restart: '1200M',
      kill_timeout: 30000, // lets BullMQ finish active jobs (worker.close() on SIGTERM)
      out_file: `${logDir}/worker-out.log`,
      error_file: `${logDir}/worker-err.log`,
      env: { ...release, NODE_ENV: 'production', PROCESS_ROLE: 'worker' },
    },
  ],
};
