import { Global, Injectable, Logger, Module, OnModuleDestroy } from '@nestjs/common';
import { createAdapter } from '@socket.io/redis-adapter';
import { Server } from 'socket.io';
import { createPubSubClient } from './common/redis/pubsub-client';
import { RedisService } from './common/redis/redis.service';
import { RealtimeService } from './modules/realtime/realtime.service';

/**
 * Realtime for the worker process. The worker has no HTTP server and no sockets, but jobs it runs (WhatsApp webhook
 * handlers) emit realtime hints. A listener-less Socket.IO server on the same Redis adapter as the API publishes those
 * emits to the API instances, which hold the real client sockets (Socket.IO "emitter" pattern).
 */
@Injectable()
class HeadlessRealtime implements OnModuleDestroy {
  private readonly io = new Server();
  private readonly clients: { quit(): Promise<unknown> }[] = [];

  constructor(redis: RedisService, realtime: RealtimeService) {
    const logger = new Logger('WorkerRealtime');
    const warn = (m: string) => logger.warn(m);
    const pub = createPubSubClient(redis.client, 'pub', warn);
    const sub = createPubSubClient(redis.client, 'sub', warn);
    this.clients.push(pub, sub);
    this.io.adapter(createAdapter(pub, sub));
    realtime.attach(this.io.of('/live'));
  }

  async onModuleDestroy(): Promise<void> {
    await this.io.close().catch(() => undefined);
    await Promise.allSettled(this.clients.map((c) => c.quit()));
  }
}

/** Global `RealtimeService` for the worker (the API gets it from `RealtimeModule`, which also hosts the gateway). */
@Global()
@Module({
  providers: [RealtimeService, HeadlessRealtime],
  exports: [RealtimeService],
})
export class WorkerRealtimeModule {}
