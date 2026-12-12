/* eslint-disable no-restricted-syntax -- runs before the Nest config module exists; env is read once here */
/**
 * Imported first by main.ts and worker.ts so Sentry can hook the runtime before anything else loads.
 * Reads process.env directly (the Nest config module has not started yet); `.env` is loaded here for local runs.
 */
import { existsSync } from 'node:fs';
import { initSentry } from './common/monitoring/sentry';

if (existsSync('.env') && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile('.env'); // never overrides variables already set
  } catch {
    /* config validation reports a broken .env later */
  }
}

initSentry(process.env);
