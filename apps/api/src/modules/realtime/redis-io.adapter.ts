import type { INestApplicationContext } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IoAdapter } from '@nestjs/platform-socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import type Redis from 'ioredis';
import type { Server, ServerOptions } from 'socket.io';
import { RedisService } from '../../common/redis/redis.service';
import type { Env } from '../../config/env.schema';

/** Socket.IO over the Redis adapter so every API instance can emit to every client (ATOL-104). */
export class RedisIoAdapter extends IoAdapter {
  private readonly clients: Redis[] = [];
  private readonly origins: string[];
  private readonly redis: RedisService;

  constructor(app: INestApplicationContext) {
    super(app);
    this.redis = app.get(RedisService);
    this.origins = app
      .get<ConfigService<Env, true>>(ConfigService)
      .get('CORS_ORIGINS', { infer: true })
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
  }

  override createIOServer(port: number, options?: ServerOptions): Server {
    const server = super.createIOServer(port, {
      ...options,
      cors: { origin: this.origins, credentials: true },
    }) as Server;
    const pub = this.redis.client.duplicate();
    const sub = this.redis.client.duplicate();
    pub.on('error', () => undefined);
    sub.on('error', () => undefined);
    this.clients.push(pub, sub);
    server.adapter(createAdapter(pub, sub));
    return server;
  }

  override async close(server: Server): Promise<void> {
    await super.close(server);
    // graceful QUIT lets the adapter's own unsubscribe calls finish before the sockets close
    await Promise.allSettled(this.clients.splice(0).map((c) => c.quit()));
  }
}
