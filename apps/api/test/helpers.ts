import { randomBytes, randomUUID } from 'node:crypto';
import { getQueueToken } from '@nestjs/bullmq';
import { INestApplication, Type } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { MESSAGING_QUEUE } from '../src/modules/messaging/messaging.types';
import { configureApp } from '../src/setup-app';

export const ADMIN = { identifier: 'admin@atol.local', password: 'Admin@12345' };
export const BM = { identifier: 'bm.mumbai@atol.local', password: 'Demo@12345' };
export const EXEC = { identifier: 'exec.mumbai@atol.local', password: 'Demo@12345' };
export const TEST_PASSWORD = 'Test@12345';

export async function createApp(controllers: Type<unknown>[] = []): Promise<INestApplication> {
  // Docker Desktop's localhost port relay (Windows) sometimes drops the first connection: retry the boot.
  for (let attempt = 1; ; attempt++) {
    const mod = await Test.createTestingModule({ imports: [AppModule], controllers }).compile();
    const app = mod.createNestApplication();
    configureApp(app);
    try {
      await app.init();
      return app;
    } catch (e) {
      await app.close().catch(() => undefined);
      if (attempt >= 5 || !/Can't reach database server/.test(String(e))) throw e;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  deviceId: string;
  user: { id: string };
}

export async function login(
  app: INestApplication,
  creds: { identifier: string; password: string },
  deviceId = `e2e-${randomUUID()}`,
): Promise<Session> {
  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .send({
      identifier: creds.identifier,
      password: creds.password,
      deviceId,
      platform: 'WEB',
      appFlavor: 'web',
    })
    .expect(200);
  return { ...res.body, deviceId };
}

export const bearer = (s: Session) => ({ Authorization: `Bearer ${s.accessToken}` });

/** A throwaway staff user (no employee row) holding the given role codes. Remove with `deleteUsers`. */
export async function createStaffUser(app: INestApplication, roleCodes: string[]) {
  const prisma = app.get(PrismaService);
  const suffix = randomBytes(5).toString('hex');
  const roles = await prisma.role.findMany({ where: { code: { in: roleCodes } } });
  const user = await prisma.user.create({
    data: {
      type: 'STAFF',
      email: `t-${suffix}@atol.test`,
      mobile: `919${Math.floor(100000000 + Math.random() * 899999999)}`,
      passwordHash: await app.get(PasswordService).hash(TEST_PASSWORD),
      userRoles: { create: roles.map((r) => ({ roleId: r.id })) },
    },
  });
  return { id: user.id, identifier: user.email as string, password: TEST_PASSWORD };
}

export async function deleteUsers(app: INestApplication, ids: string[]): Promise<void> {
  if (!ids.length) return;
  await app.get(PrismaService).user.deleteMany({ where: { id: { in: ids } } });
}

/** Waits until the messaging worker has no waiting or active jobs, so closing the app never cuts a job off mid-flight. */
export async function drainMessaging(app: INestApplication, timeoutMs = 10_000): Promise<void> {
  const queue = app.get<Queue>(getQueueToken(MESSAGING_QUEUE));
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    const c = await queue.getJobCounts('waiting', 'active', 'delayed');
    if (!c['waiting'] && !c['active']) return;
    await new Promise((r) => setTimeout(r, 100));
  }
}
