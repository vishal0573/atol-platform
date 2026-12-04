import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import semver from 'semver';
import { AppException } from '../../common/exceptions/app.exception';
import { APP_MIN_VERSION_FLAVORS } from './settings.registry';
import { SettingsService } from './settings.service';

type KnownFlavor = (typeof APP_MIN_VERSION_FLAVORS)[number];
const isKnownFlavor = (v: string): v is KnownFlavor =>
  (APP_MIN_VERSION_FLAVORS as readonly string[]).includes(v);

/** Pure decision: is `version` allowed given the minimum? Missing/unparseable versions are treated as too old. */
export function isVersionAllowed(version: string | undefined, min: string): boolean {
  if (min === '0.0.0') return true;
  const parsed = version ? semver.valid(semver.coerce(version)) : null;
  return !!parsed && semver.gte(parsed, min);
}

/**
 * X-App-Version / X-App-Flavor gate (ATOL-223, doc 03 section 1): below `settings.app.minVersion.<flavor>` the API
 * answers 426 APP_UPGRADE_REQUIRED and names the minimum in `X-Min-App-Version`. Requests without a flavor (browsers,
 * tools) and unknown flavors are not gated.
 */
@Injectable()
export class AppVersionMiddleware implements NestMiddleware {
  constructor(private readonly settings: SettingsService) {}

  async use(req: Request, res: Response, next: NextFunction): Promise<void> {
    // Thrown errors reach the global exception filter (Nest wraps middleware), so the 426 is problem+json.
    const flavor = String(req.headers['x-app-flavor'] ?? '').toLowerCase();
    if (
      !flavor ||
      !isKnownFlavor(flavor) ||
      /\/(health|version)$/.test((req.originalUrl ?? req.url).split('?')[0] ?? '')
    )
      return next();
    const min = await this.settings.get(`app.minVersion.${flavor}`);
    res.setHeader('X-Min-App-Version', min);
    const header = req.headers['x-app-version'];
    const version = (Array.isArray(header) ? header[0] : header)?.trim();
    if (!isVersionAllowed(version, min)) {
      throw new AppException(
        'APP_UPGRADE_REQUIRED',
        { min },
        { headers: { 'X-Min-App-Version': min } },
      );
    }
    next();
  }
}
