import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ConnectionOptions } from 'bullmq';
import type { Env } from '../../config/env.schema';

/** BullMQ connection options from REDIS_URL (workers need `maxRetriesPerRequest: null`). */
export function bullConnection(url: string): ConnectionOptions {
  const u = new URL(url);
  const db = u.pathname.replace('/', '');
  return {
    host: u.hostname,
    port: Number(u.port || 6379),
    username: u.username ? decodeURIComponent(u.username) : undefined,
    password: u.password ? decodeURIComponent(u.password) : undefined,
    db: db ? Number(db) : 0,
    tls: u.protocol === 'rediss:' ? {} : undefined,
    maxRetriesPerRequest: null,
  };
}

/** Shared BullMQ root config (queue prefix `BULL_PREFIX`, Redis `REDIS_URL`). Import once where queues are registered. */
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        connection: bullConnection(config.get('REDIS_URL', { infer: true })),
        prefix: config.get('BULL_PREFIX', { infer: true }),
        // Queues that pass their own job options keep them; these only stop Redis filling up with finished jobs.
        defaultJobOptions: {
          removeOnComplete: { age: 7 * 86_400, count: 1000 },
          removeOnFail: { age: 30 * 86_400 },
        },
      }),
    }),
  ],
  exports: [BullModule],
})
export class QueueModule {}
