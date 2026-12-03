import { INestApplication } from '@nestjs/common';
import { AddressInfo } from 'node:net';
import { io, Socket } from 'socket.io-client';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { RealtimeService } from '../src/modules/realtime/realtime.service';
import { Rooms } from '../src/modules/realtime/rooms';
import { EXEC, bearer, createApp, login } from './helpers';

const urlOf = (app: INestApplication) =>
  `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/live`;

const connect = (app: INestApplication, auth: Record<string, unknown>) =>
  new Promise<Socket>((resolve, reject) => {
    const socket = io(urlOf(app), {
      auth,
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', (err) => {
      socket.close();
      reject(err);
    });
  });

const once = <T = unknown>(socket: Socket, event: string, ms = 5000) =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), ms);
    socket.once(event, (payload: T) => {
      clearTimeout(t);
      resolve(payload);
    });
  });

const emitAck = <T>(socket: Socket, event: string, body: unknown) =>
  new Promise<T>((resolve) => socket.emit(event, body, resolve));

describe('Socket.IO /live (e2e, two API instances over the Redis adapter)', () => {
  let a: INestApplication;
  let b: INestApplication;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    a = await createApp();
    b = await createApp();
    await a.listen(0, '127.0.0.1');
    await b.listen(0, '127.0.0.1');
  });
  afterAll(async () => {
    sockets.forEach((s) => s.close());
    await a.close();
    await b.close();
  });

  const open = async (app: INestApplication, auth: Record<string, unknown>) => {
    const s = await connect(app, auth);
    sockets.push(s);
    return s;
  };

  it('rejects unauthenticated, garbage and revoked-device handshakes', async () => {
    await expect(connect(a, {})).rejects.toMatchObject({
      message: 'UNAUTHENTICATED',
      data: { code: 'UNAUTHENTICATED' },
    });
    await expect(connect(a, { token: 'not-a-jwt' })).rejects.toMatchObject({
      data: { code: 'UNAUTHENTICATED' },
    });
    const s = await login(a, EXEC);
    await expect(
      connect(a, { token: s.accessToken, deviceId: 'someone-elses-device' }),
    ).rejects.toMatchObject({
      data: { code: 'DEVICE_REVOKED' },
    });
    const list = await request(a.getHttpServer())
      .get('/api/v1/me/devices')
      .set(bearer(s))
      .expect(200);
    await request(a.getHttpServer())
      .delete(`/api/v1/me/devices/${list.body.data[0].id}`)
      .set(bearer(s))
      .expect(204);
    await expect(connect(a, { token: s.accessToken })).rejects.toMatchObject({
      data: { code: 'DEVICE_REVOKED' },
    });
  });

  it('an event emitted on instance B reaches a client connected to instance A (user and branch rooms)', async () => {
    const s = await login(a, EXEC);
    const prisma = a.get(PrismaService);
    const emp = (
      await prisma.user.findUniqueOrThrow({ where: { id: s.user.id }, include: { employee: true } })
    ).employee!;
    const client = await open(a, { token: s.accessToken, deviceId: s.deviceId });

    const gotUser = once<{ id: string; clientRatePaise?: number }>(client, 'notification.new');
    b.get(RealtimeService).toUser(s.user.id, 'notification.new', {
      id: 'n1',
      clientRatePaise: 99_000,
    });
    const payload = await gotUser;
    expect(payload).toEqual({ id: 'n1' }); // confidential groups never leave through sockets

    const gotBranch = once(client, 'requirement.updated');
    b.get(RealtimeService).toBranch(emp.homeBranchId as string, 'requirement.updated', {
      kind: 'placement',
      id: 'x',
    });
    expect(await gotBranch).toEqual({ kind: 'placement', id: 'x' });
  });

  it('does not deliver to users outside the room', async () => {
    const s = await login(a, EXEC);
    const client = await open(a, { token: s.accessToken });
    let received = false;
    client.on('notification.new', () => (received = true));
    b.get(RealtimeService).toUser('11111111-1111-4111-8111-111111111111', 'notification.new', {
      id: 'other',
    });
    b.get(RealtimeService).toBranch('22222222-2222-4222-8222-222222222222', 'requirement.updated', {
      id: 'other',
    });
    await new Promise((r) => setTimeout(r, 400));
    expect(received).toBe(false);
  });

  it('join is authorised server-side: own branch ok, other branch / unknown shapes / unseen requirement denied', async () => {
    const s = await login(a, EXEC);
    const prisma = a.get(PrismaService);
    const pune = await prisma.branch.findFirstOrThrow({ where: { code: 'PUN' } });
    const client = await open(a, { token: s.accessToken });

    expect(await emitAck(client, 'join', { room: Rooms.user(s.user.id) })).toEqual({ ok: true });

    const denied = once<{ code: string }>(client, 'error');
    expect(await emitAck(client, 'join', { room: Rooms.branch(pune.id) })).toEqual({ ok: false });
    expect((await denied).code).toBe('FORBIDDEN');

    for (const room of [
      'mgmt:company',
      'admin',
      'vendor:11111111-1111-4111-8111-111111111111',
      Rooms.requirement('enquiry', '11111111-1111-4111-8111-111111111111'),
      42,
    ]) {
      const err = once(client, 'error');
      expect(await emitAck(client, 'join', { room })).toEqual({ ok: false });
      await err;
    }
    const pong = once<{ at: number }>(client, 'pong');
    client.emit('ping');
    expect((await pong).at).toEqual(expect.any(Number));
  });

  it('remote logout on one instance closes the socket on the other and sends session.revoked', async () => {
    const s = await login(a, EXEC, 'rt-device-remote-logout-1');
    const client = await open(a, { token: s.accessToken });
    const revoked = once<{ reason: string }>(client, 'session.revoked');
    const closed = once(client, 'disconnect');
    const list = await request(b.getHttpServer())
      .get('/api/v1/me/devices')
      .set(bearer(s))
      .expect(200);
    const mine = list.body.data.find((d: { deviceId: string }) => d.deviceId === s.deviceId);
    await request(b.getHttpServer())
      .delete(`/api/v1/me/devices/${mine.id}`)
      .set(bearer(s))
      .expect(204);
    expect((await revoked).reason).toBe('REMOTE_LOGOUT_SELF');
    await closed;
  });
});
