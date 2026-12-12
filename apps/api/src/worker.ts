import './instrument'; // must stay first: Sentry hooks the runtime before anything else loads
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';

/**
 * Worker entrypoint: `node dist/worker.js`. Runs the queue consumers and job schedulers (messaging, WhatsApp webhooks,
 * analytics refresh, scheduled reports). Production sets WORKERS_ENABLED=false on the API so nothing runs twice (doc 07).
 */
async function bootstrap(): Promise<void> {
  // Must be set before the config module is imported (it reads process.env once).
  // eslint-disable-next-line no-restricted-syntax -- bootstrap sets the role before the config module reads env
  process.env['PROCESS_ROLE'] = 'worker';
  const { WorkerModule } = await import('./worker.module');
  const app = await NestFactory.createApplicationContext(WorkerModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks(); // SIGTERM/SIGINT close BullMQ workers (PM2 kill_timeout) and Redis/Prisma
  app.get(Logger).log('worker started');
}

bootstrap().catch((err: unknown) => {
  console.error('worker failed to start:', err instanceof Error ? err.message : err);
  process.exit(1);
});
