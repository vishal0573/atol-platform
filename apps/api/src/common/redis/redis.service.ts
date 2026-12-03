import { Global, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import type { Env } from '../../config/env.schema';

/** ioredis connections: `client` (REDIS_URL: queues, sockets) and `cache` (REDIS_CACHE_URL: cache, throttler). */
@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  readonly client: Redis;
  readonly cache: Redis;

  constructor(config: ConfigService<Env, true>) {
    const url = config.get('REDIS_URL', { infer: true });
    const cacheUrl = config.get('REDIS_CACHE_URL', { infer: true }) ?? url;
    this.client = this.connect(url);
    this.cache = cacheUrl === url ? this.client : this.connect(cacheUrl);
  }

  private connect(url: string): Redis {
    const redis = new Redis(url, { maxRetriesPerRequest: 2, enableReadyCheck: true });
    redis.on('error', (err) => this.logger.warn(`Redis error: ${err.message}`));
    return redis;
  }

  async ping(timeoutMs = 1500): Promise<void> {
    const result = await Promise.race([
      this.client.ping(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Redis ping timeout')), timeoutMs),
      ),
    ]);
    if (result !== 'PONG') throw new Error('Unexpected Redis reply');
  }

  async onModuleDestroy(): Promise<void> {
    this.client.disconnect();
    if (this.cache !== this.client) this.cache.disconnect();
  }
}

@Global()
@Module({ providers: [RedisService], exports: [RedisService] })
export class RedisModule {}
