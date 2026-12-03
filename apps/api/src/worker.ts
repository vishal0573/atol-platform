import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';

/**
 * Worker entrypoint: `node dist/worker.js`. Runs the same processors that the API starts when WORKERS_ENABLED=true,
 * so production can set WORKERS_ENABLED=false on the API and scale workers separately (doc 07).
 */
async function bootstrap(): Promise<void> {
  // Must be set before the config module is imported (it reads process.env once).
  // eslint-disable-next-line no-restricted-syntax -- bootstrap sets the role before the config module reads env
  process.env['PROCESS_ROLE'] = 'worker';
  const { WorkerModule } = await import('./worker.module');
  const app = await NestFactory.createApplicationContext(WorkerModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();
  app.get(Logger).log('worker started');
}

void bootstrap();
