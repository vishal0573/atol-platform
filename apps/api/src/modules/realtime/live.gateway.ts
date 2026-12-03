import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { AccessService } from '../auth/access.service';
import { RealtimeAuthService } from './realtime-auth.service';
import { RealtimeService } from './realtime.service';
import { RoomPolicy } from './room-policy.service';
import { autoRooms, parseRoom } from './rooms';

interface LiveSocketData {
  user: AuthUser;
}
type LiveSocket = Socket & { data: LiveSocketData };

const MAX_EXTRA_ROOMS = 50;

/** Socket.IO namespace `/live` (doc 03 section 7). Redis adapter is installed by `RedisIoAdapter`. */
@WebSocketGateway({ namespace: '/live' })
export class LiveGateway implements OnGatewayInit, OnGatewayConnection {
  private readonly logger = new Logger(LiveGateway.name);

  constructor(
    private readonly auth: RealtimeAuthService,
    private readonly policy: RoomPolicy,
    private readonly access: AccessService,
    private readonly realtime: RealtimeService,
  ) {}

  afterInit(namespace: Namespace): void {
    this.realtime.attach(namespace);
    // Handshake auth: an unauthenticated socket is rejected before it connects.
    namespace.use((socket, next) => {
      this.auth
        .authenticate(socket.handshake)
        .then((user) => {
          (socket.data as LiveSocketData).user = user;
          next();
        })
        .catch((err: unknown) => {
          const code = err instanceof AppException ? err.code : 'UNAUTHENTICATED';
          const error = new Error(code) as Error & { data?: unknown };
          error.data = { code };
          next(error);
        });
    });
  }

  async handleConnection(socket: LiveSocket): Promise<void> {
    await socket.join(autoRooms(socket.data.user));
    this.logger.debug(`socket connected user=${socket.data.user.id}`);
  }

  @SubscribeMessage('join')
  async join(
    @ConnectedSocket() socket: LiveSocket,
    @MessageBody() body: { room?: unknown },
  ): Promise<{ ok: boolean }> {
    const room = body?.room;
    // Re-check the principal (cached 30 s) so a revoked or demoted user cannot keep joining rooms.
    const user = await this.access.getPrincipal(socket.data.user.id, socket.data.user.deviceId);
    if (!user) {
      socket.emit('session.revoked', { reason: 'SESSION_ENDED' });
      socket.disconnect(true);
      return { ok: false };
    }
    socket.data.user = user;
    const extra = [...socket.rooms].filter((r) => parseRoom(r)?.type === 'requirement').length;
    if (!parseRoom(room) || extra >= MAX_EXTRA_ROOMS || !(await this.policy.canJoin(user, room))) {
      socket.emit('error', {
        code: 'FORBIDDEN',
        room: typeof room === 'string' ? room.slice(0, 100) : null,
      });
      return { ok: false };
    }
    await socket.join(room as string);
    return { ok: true };
  }

  @SubscribeMessage('leave')
  async leave(
    @ConnectedSocket() socket: LiveSocket,
    @MessageBody() body: { room?: unknown },
  ): Promise<{ ok: boolean }> {
    const parsed = parseRoom(body?.room);
    // Only requirement rooms are client-managed; automatic rooms stay for the life of the connection.
    if (!parsed || parsed.type !== 'requirement') return { ok: false };
    await socket.leave(body.room as string);
    return { ok: true };
  }

  @SubscribeMessage('ping')
  ping(): { event: string; data: { at: number } } {
    return { event: 'pong', data: { at: Date.now() } };
  }
}
