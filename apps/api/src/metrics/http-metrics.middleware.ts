import { Injectable, NestMiddleware } from '@nestjs/common';
import { InjectMetric } from '@willsoto/nestjs-prometheus';
import type { NextFunction, Request, Response } from 'express';
import type { Histogram } from 'prom-client';

export const HTTP_DURATION_METRIC = 'http_request_duration_seconds';

/**
 * Route label: the Express route template (`/api/v1/vendors/:id`), never the raw URL, so ids and query strings cannot
 * blow up the label set. Requests that matched no route are `unmatched`.
 */
export function routeLabel(req: Pick<Request, 'baseUrl' | 'route'>): string {
  const path = (req.route as { path?: unknown } | undefined)?.path;
  // the catch-all the middleware itself is mounted on is not a real route
  return typeof path === 'string' && !path.includes('*')
    ? `${req.baseUrl ?? ''}${path}`
    : 'unmatched';
}

/** Records every HTTP request (including 401/404) in `http_request_duration_seconds{method,route,status}`. */
@Injectable()
export class HttpMetricsMiddleware implements NestMiddleware {
  constructor(@InjectMetric(HTTP_DURATION_METRIC) private readonly histogram: Histogram<string>) {}

  use(req: Request, res: Response, next: NextFunction): void {
    const end = this.histogram.startTimer();
    res.on('finish', () => {
      const route = routeLabel(req);
      if (route === '/metrics') return;
      end({ method: req.method, route, status: String(res.statusCode) });
    });
    next();
  }
}
