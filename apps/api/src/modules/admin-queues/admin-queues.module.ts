import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import { BullBoardModule } from '@bull-board/nestjs';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { QueueModule } from '../../common/queue/queue.module';
import type { Env } from '../../config/env.schema';
import { AccessService } from '../auth/access.service';
import { AuthModule } from '../auth/auth.module';
import { MESSAGING_QUEUE } from '../messaging/messaging.types';
import { TIMERS_QUEUE } from '../requirements/timers.service';
import { AdminQueuesController } from './admin-queues.controller';
import { jwtKeyMaterial } from '../auth/jwt.strategy';
import { bullBoardGuard } from './bull-board.guard';

/**
 * Bull Board (ATOL-432) at `/api/v1/admin/queues`, admin only: a valid access token (Bearer header, or the cookie set
 * by `POST /admin/queues/session` for the browser UI) of a user holding `config.manage`, optionally from an allow-listed IP.
 * It is not a Nest controller, so the guard is plain Express middleware that never lets an anonymous request through.
 */
@Module({
  controllers: [AdminQueuesController],
  imports: [
    QueueModule,
    AuthModule,
    BullModule.registerQueue({ name: TIMERS_QUEUE }, { name: MESSAGING_QUEUE }),
    BullBoardModule.forRootAsync({
      imports: [AuthModule],
      inject: [JwtService, AccessService, ConfigService],
      useFactory: (jwt: JwtService, access: AccessService, config: ConfigService<Env, true>) => ({
        route: '/admin/queues',
        adapter: ExpressAdapter,
        middleware: bullBoardGuard({
          jwt,
          algorithms: [jwtKeyMaterial(config).algorithm],
          access,
          allowIps: config
            .get('ADMIN_QUEUES_IP_ALLOWLIST', { infer: true })
            .split(',')
            .map((s: string) => s.trim())
            .filter(Boolean),
          secureCookie: config.get('NODE_ENV', { infer: true }) === 'production',
        }),
      }),
    }),
    BullBoardModule.forFeature(
      { name: TIMERS_QUEUE, adapter: BullMQAdapter },
      { name: MESSAGING_QUEUE, adapter: BullMQAdapter },
    ),
  ],
})
export class AdminQueuesModule {}
