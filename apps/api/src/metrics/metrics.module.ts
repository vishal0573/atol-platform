import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import {
  makeGaugeProvider,
  makeHistogramProvider,
  PrometheusModule,
} from '@willsoto/nestjs-prometheus';
import { HTTP_DURATION_METRIC, HttpMetricsMiddleware } from './http-metrics.middleware';
import { MetricsController } from './metrics.controller';
import { MetricsTokenGuard } from './metrics-token.guard';
import { QUEUE_JOBS_METRIC, QUEUE_UP_METRIC, QueueMetricsService } from './queue-metrics.service';

/**
 * Prometheus metrics (doc 12 section 8.2): Node process defaults, HTTP duration by route template, queue depth per
 * queue. The endpoint is `/metrics`, gated by METRICS_ENABLED and a bearer METRICS_TOKEN (no JWT). Only the API process
 * serves it; queue depth is read from Redis so it covers what the worker consumes too. Not exposed by the worker, see
 * docs/runbooks/alerts.md ("Metrics").
 */
@Module({
  imports: [
    PrometheusModule.register({
      path: '/metrics',
      controller: MetricsController,
      defaultMetrics: { enabled: true },
    }),
  ],
  providers: [
    MetricsTokenGuard,
    HttpMetricsMiddleware,
    QueueMetricsService,
    makeHistogramProvider({
      name: HTTP_DURATION_METRIC,
      help: 'HTTP request duration in seconds by method, route template and status',
      labelNames: ['method', 'route', 'status'],
      buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    }),
    makeGaugeProvider({
      name: QUEUE_UP_METRIC,
      help: '1 when queue depth could be read from Redis, else 0',
    }),
    makeGaugeProvider({
      name: QUEUE_JOBS_METRIC,
      help: 'BullMQ jobs per queue and state (waiting, active, delayed, failed)',
      labelNames: ['queue', 'state'],
      inject: [QueueMetricsService],
      async collect(svc: QueueMetricsService) {
        await svc.collect(this);
      },
    }),
  ],
})
export class MetricsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(HttpMetricsMiddleware).forRoutes('*');
  }
}
