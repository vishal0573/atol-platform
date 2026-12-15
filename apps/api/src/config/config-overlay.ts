import { ConfigService } from '@nestjs/config';
import { envObjectSchema, type Env } from './env.schema';

/**
 * Integration values saved in Administration > Integrations (D-114) sit on top of the server env file: when a key has
 * a saved value, `ConfigService.get` returns it instead of the env value. Every adapter that reads its keys at the
 * moment of use therefore follows the admin screen without a restart. Only keys in the integration catalogue are
 * ever put here (IntegrationSettingsService enforces it), so database, JWT and encryption keys stay env-only.
 */
const overlay = new Map<string, unknown>();
let version = 0;
let lastRaw = '';

/** Parses a stored string with the env schema of that key (booleans, numbers, enums, URLs, defaults). */
export function parseEnvValue(key: string, raw: string): unknown {
  const field = (envObjectSchema.shape as Record<string, import('zod').ZodTypeAny>)[key];
  if (!field) throw new Error(`unknown setting ${key}`);
  const r = field.safeParse(raw);
  if (!r.success) throw new Error(r.error.issues[0]?.message ?? 'invalid value');
  return r.data;
}

/** Replaces every overlay value at once (a reload never shows half old, half new values). */
export function setOverlay(values: Record<string, string>): void {
  const raw = JSON.stringify(Object.entries(values).sort(([a], [b]) => a.localeCompare(b)));
  if (raw === lastRaw) return; // periodic reloads with no change keep cached clients
  lastRaw = raw;
  const next = new Map<string, unknown>();
  for (const [k, text] of Object.entries(values)) {
    try {
      next.set(k, parseEnvValue(k, text));
    } catch {
      // a value that no longer parses (schema changed) is ignored: the env value applies
    }
  }
  overlay.clear();
  for (const [k, v] of next) overlay.set(k, v);
  version++;
}

export function overlayHas(key: string): boolean {
  return overlay.has(key);
}

/** Bumps on every reload; adapters that cache a client compare it to know when to rebuild. */
export function overlayVersion(): number {
  return version;
}

/** The env value only, ignoring the overlay (for showing where a value comes from). */
export function envOnly<K extends keyof Env>(config: ConfigService<Env, true>, key: K): Env[K] {
  return (originalGet as (this: unknown, k: string, o?: unknown) => Env[K]).call(config, key, {
    infer: true,
  });
}

let originalGet: ConfigService['get'];
let installed = false;

/** Patches ConfigService once per process. Idempotent; tests can call it freely. */
export function installConfigOverlay(): void {
  if (installed) return;
  installed = true;
  originalGet = ConfigService.prototype.get;
  ConfigService.prototype.get = function patchedGet(this: ConfigService, ...args: unknown[]) {
    const key = args[0];
    if (typeof key === 'string' && overlay.has(key)) return overlay.get(key);
    return (originalGet as (...a: unknown[]) => unknown).apply(this, args);
  } as ConfigService['get'];
}

/** Test helper. */
export function clearOverlayForTests(): void {
  overlay.clear();
  lastRaw = '';
  version++;
}
