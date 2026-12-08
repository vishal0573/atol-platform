import 'reflect-metadata';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ADMIN_APPROVAL_CODES, CHANGE_APPROVAL_CODES } from '@atol/shared';
import {
  CHANGE_REQUEST_KIND_KEY,
  OPERATIONAL_ACTION_KEY,
  REQUIRE_PERMISSIONS_KEY,
} from '../../../common/decorators/auth.decorators';
import type { ChangeKind } from './change-kinds';
import { ALL_CHANGE_KIND_CLASSES } from './change-kinds-registry';

/**
 * D-95: an MD / Director gets 403 APPROVAL_REQUIRED on every non-GET route guarded by a CHANGE_APPROVAL_CODES permission.
 * Each such route must therefore either name the change-request kind they send instead (@CoveredByChangeKind) or be marked
 * as an operation that changes no configuration or access (@OperationalAction), so no route is a dead end.
 */
const SRC = join(__dirname, '..', '..', '..');
const SAFE = new Set<number>([RequestMethod.GET, RequestMethod.HEAD, RequestMethod.OPTIONS]);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return name.endsWith('.ts') && !name.endsWith('.spec.ts') && !name.endsWith('.d.ts')
      ? [full]
      : [];
  });
}

interface RouteInfo {
  id: string;
  method: number;
  permissions: string[];
  kind?: string;
  operational: boolean;
}

function guardedWriteRoutes(): RouteInfo[] {
  const out: RouteInfo[] = [];
  for (const file of sourceFiles(SRC)) {
    if (!readFileSync(file, 'utf8').includes('@Controller(')) continue;
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require(file) as Record<string, unknown>;
    for (const cls of Object.values(mod)) {
      if (typeof cls !== 'function' || !Reflect.hasMetadata(PATH_METADATA, cls)) continue;
      const proto = (cls as { prototype: object }).prototype;
      for (const name of Object.getOwnPropertyNames(proto)) {
        const handler = (proto as Record<string, unknown>)[name];
        if (typeof handler !== 'function') continue;
        const method = Reflect.getMetadata(METHOD_METADATA, handler) as number | undefined;
        if (method === undefined || SAFE.has(method)) continue;
        // same lookup as Reflector.getAllAndOverride: the handler first, then the class
        const permissions = (Reflect.getMetadata(REQUIRE_PERMISSIONS_KEY, handler) ??
          Reflect.getMetadata(REQUIRE_PERMISSIONS_KEY, cls) ??
          []) as string[];
        if (!permissions.some((c) => (CHANGE_APPROVAL_CODES as readonly string[]).includes(c)))
          continue;
        const path = `${String(Reflect.getMetadata(PATH_METADATA, cls))}/${String(
          Reflect.getMetadata(PATH_METADATA, handler),
        )}`;
        out.push({
          id: `${RequestMethod[method]} ${path} (${(cls as { name: string }).name}.${name})`,
          method,
          permissions,
          kind: (Reflect.getMetadata(CHANGE_REQUEST_KIND_KEY, handler) ??
            Reflect.getMetadata(CHANGE_REQUEST_KIND_KEY, cls)) as string | undefined,
          operational: !!(
            Reflect.getMetadata(OPERATIONAL_ACTION_KEY, handler) ??
            Reflect.getMetadata(OPERATIONAL_ACTION_KEY, cls)
          ),
        });
      }
    }
  }
  return out;
}

// the kinds only keep their collaborators until a method runs, so they can be built with no arguments
const kinds = new Map<string, ChangeKind>(
  ALL_CHANGE_KIND_CLASSES.map((K) => {
    const k = new (K as unknown as new (...a: unknown[]) => ChangeKind)(
      ...Array.from({ length: 6 }, () => ({})),
    );
    return [k.kind, k];
  }),
);

describe('MD / Director dead ends (D-95)', () => {
  const routes = guardedWriteRoutes();

  it('finds the guarded write routes', () => {
    expect(routes.length).toBeGreaterThan(30);
  });

  it('every non-GET route under a change-approval code has a change kind or is an operational action', () => {
    const open = routes.filter((r) => !r.kind && !r.operational).map((r) => r.id);
    expect(open).toEqual([]);
  });

  it('no route is both a configuration change and an operational action', () => {
    expect(routes.filter((r) => r.kind && r.operational).map((r) => r.id)).toEqual([]);
  });

  it('a named kind exists and carries the permission the route is guarded by', () => {
    const bad = routes
      .filter((r) => r.kind)
      .filter((r) => {
        const k = kinds.get(r.kind as string);
        return !k || !r.permissions.includes(k.permission);
      })
      .map((r) => `${r.id} -> ${r.kind}`);
    expect(bad).toEqual([]);
  });

  it('every change-approval code has at least one kind to send its changes with', () => {
    const covered = new Set([...kinds.values()].map((k) => k.permission));
    expect(CHANGE_APPROVAL_CODES.filter((c) => !covered.has(c))).toEqual([]);
  });

  it('every non-GET route the administrator may not write directly (D-97) has a change kind', () => {
    const adminRoutes = routes.filter((r) =>
      r.permissions.some((c) => (ADMIN_APPROVAL_CODES as readonly string[]).includes(c)),
    );
    expect(adminRoutes.length).toBeGreaterThanOrEqual(6);
    expect(adminRoutes.filter((r) => !r.kind || r.operational).map((r) => r.id)).toEqual([]);
  });

  it('kind names are unique', () => {
    expect(kinds.size).toBe(ALL_CHANGE_KIND_CLASSES.length);
  });
});
