import { INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import {
  IS_AUTHENTICATED_KEY,
  IS_PUBLIC_KEY,
  REQUIRE_PERMISSIONS_KEY,
  STAFF_ONLY_KEY,
  VENDOR_ONLY_KEY,
} from '../../src/common/decorators/auth.decorators';
import { IDEMPOTENCY_REQUIRED_KEY } from '../../src/common/idempotency/idempotency.decorators';
import { API_PREFIX } from '../../src/setup-app';

export interface RouteInfo {
  /** "GET /api/v1/placements/:id" */
  key: string;
  method: string;
  path: string;
  controller: string;
  handler: string;
  isPublic: boolean;
  authenticated: boolean;
  vendorOnly: boolean;
  staffOnly: boolean;
  permissions: string[];
  idempotent: boolean;
  /** Path parameters, e.g. ["id"]. */
  params: string[];
}

const join = (...parts: string[]) =>
  '/' +
  parts
    .flatMap((p) => p.split('/'))
    .filter(Boolean)
    .join('/');

/**
 * Every route registered on the Nest app, read from controller metadata at runtime (nothing is hand-listed), so a
 * new route shows up here automatically.
 */
export function enumerateRoutes(app: INestApplication): RouteInfo[] {
  const discovery = app.get(DiscoveryService);
  const scanner = app.get(MetadataScanner);
  const reflector = app.get(Reflector);
  const out: RouteInfo[] = [];
  for (const wrapper of discovery.getControllers()) {
    const { instance, metatype } = wrapper;
    if (!instance || !metatype) continue;
    const proto = Object.getPrototypeOf(instance);
    const ctrlPaths: string[] = [].concat(Reflect.getMetadata(PATH_METADATA, metatype) ?? '');
    for (const name of scanner.getAllMethodNames(proto)) {
      const handler = proto[name];
      const method = Reflect.getMetadata(METHOD_METADATA, handler);
      if (method === undefined) continue;
      const paths: string[] = [].concat(Reflect.getMetadata(PATH_METADATA, handler) ?? '');
      const targets = [handler, metatype];
      const flag = (k: string) => !!reflector.getAllAndOverride<boolean>(k, targets);
      for (const cp of ctrlPaths) {
        for (const hp of paths) {
          const path = join(API_PREFIX, cp, hp);
          const m = RequestMethod[method as number] as string;
          out.push({
            key: `${m} ${path}`,
            method: m,
            path,
            controller: metatype.name,
            handler: name,
            isPublic: flag(IS_PUBLIC_KEY),
            authenticated: flag(IS_AUTHENTICATED_KEY),
            vendorOnly: flag(VENDOR_ONLY_KEY),
            staffOnly: flag(STAFF_ONLY_KEY),
            permissions:
              reflector.getAllAndOverride<string[]>(REQUIRE_PERMISSIONS_KEY, targets) ?? [],
            idempotent: flag(IDEMPOTENCY_REQUIRED_KEY),
            params: [...path.matchAll(/:(\w+)/g)].map((x) => x[1] as string),
          });
        }
      }
    }
  }
  return out.sort((a, b) => a.key.localeCompare(b.key));
}
