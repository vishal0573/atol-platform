import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { createApp, createStaffUser, deleteUsers, login, TEST_PASSWORD } from './helpers';

const NEW_PASSWORD = 'Brand-New-Pass-77';
const BYPASS = '000000';

describe('Staff password reset by OTP (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const created: string[] = [];
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.otpChallenge.deleteMany({ where: { userId: { in: created } } });
    await deleteUsers(app, created);
    await app.close();
  });

  const staff = async () => {
    const u = await createStaffUser(app, ['EXECUTIVE']);
    created.push(u.id);
    return u;
  };
  const forgot = (identifier: string) =>
    http().post('/api/v1/auth/password/forgot').send({ identifier });
  const reset = (identifier: string, code: string, newPassword = NEW_PASSWORD) =>
    http().post('/api/v1/auth/password/reset').send({ identifier, code, newPassword });
  const resetAudit = (userId: string, reason: string) =>
    prisma.auditLog.count({ where: { entityId: userId, reason } });

  it('happy path: reset, old password dies, new one works, audited, notified', async () => {
    const u = await staff();
    const res = await forgot(u.identifier).expect(200);
    expect(res.body).toEqual({
      challengeId: expect.any(String),
      resendAfterSec: expect.any(Number),
      expiresInSec: 300,
    });
    expect(
      await prisma.otpChallenge.count({ where: { userId: u.id, purpose: 'PASSWORD_RESET' } }),
    ).toBe(1);
    await reset(u.identifier, BYPASS).expect(204);
    await http()
      .post('/api/v1/auth/login')
      .send({
        identifier: u.identifier,
        password: TEST_PASSWORD,
        deviceId: 'pr-dev',
        platform: 'WEB',
      })
      .expect(401);
    await http()
      .post('/api/v1/auth/login')
      .send({
        identifier: u.identifier,
        password: NEW_PASSWORD,
        deviceId: 'pr-dev',
        platform: 'WEB',
      })
      .expect(200);
    expect(await resetAudit(u.id, 'PASSWORD_RESET_REQUESTED')).toBe(1);
    expect(await resetAudit(u.id, 'PASSWORD_RESET')).toBe(1);
    const logs = JSON.stringify(
      await prisma.auditLog.findMany({
        where: { entityId: u.id, reason: { startsWith: 'PASSWORD_RESET' } },
      }),
    );
    expect(logs).not.toContain(NEW_PASSWORD);
    expect(logs).not.toContain(BYPASS);
    expect(
      await prisma.notification.count({ where: { userId: u.id, type: 'password.changed' } }),
    ).toBe(1);
    // a used code cannot be replayed
    await reset(u.identifier, BYPASS, 'Another-Pass-88').expect(401);
  });

  it('works with the mobile number too', async () => {
    const u = await staff();
    const mobile = (await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).mobile;
    await forgot(mobile).expect(200);
    await reset(mobile, BYPASS).expect(204);
    await login(app, { identifier: u.identifier, password: NEW_PASSWORD });
  });

  it('wrong OTP -> 401 OTP_INVALID and the password is unchanged', async () => {
    const u = await staff();
    await forgot(u.identifier).expect(200);
    const res = await reset(u.identifier, '111111').expect(401);
    expect(res.body.code).toBe('OTP_INVALID');
    await login(app, u);
  });

  it('expired OTP -> 401 OTP_EXPIRED', async () => {
    const u = await staff();
    await forgot(u.identifier).expect(200);
    await prisma.otpChallenge.updateMany({
      where: { userId: u.id, purpose: 'PASSWORD_RESET' },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const res = await reset(u.identifier, BYPASS).expect(401);
    expect(res.body.code).toBe('OTP_EXPIRED');
    await login(app, u);
  });

  it('attempts exhausted -> 429 OTP_THROTTLED even with the right code', async () => {
    const u = await staff();
    await forgot(u.identifier).expect(200);
    for (let i = 0; i < 5; i++) await reset(u.identifier, '111111').expect(401);
    const res = await reset(u.identifier, BYPASS).expect(429);
    expect(res.body.code).toBe('OTP_THROTTLED');
    await login(app, u);
  });

  it('unknown identifier gets the same 200 shape and can never reset', async () => {
    const known = await staff();
    const a = await forgot(known.identifier).expect(200);
    const b = await forgot(`nobody-${Date.now()}@atol.test`).expect(200);
    const c = await forgot(`not a valid identifier ${Date.now()}`).expect(200);
    for (const r of [b, c]) {
      expect(Object.keys(r.body).sort()).toEqual(Object.keys(a.body).sort());
      expect(r.body.expiresInSec).toBe(a.body.expiresInSec);
      expect(r.body.resendAfterSec).toBe(a.body.resendAfterSec);
    }
    const res = await reset(`nobody-${Date.now()}@atol.test`, BYPASS).expect(401);
    expect(res.body.code).toBe('OTP_INVALID');
  });

  it('per-account resend limit applies to known and unknown identifiers alike', async () => {
    const u = await staff();
    const ghost = `ghost-${Date.now()}@atol.test`;
    for (const id of [u.identifier, ghost]) {
      for (let i = 0; i < 3; i++) await forgot(id).expect(200);
      const res = await forgot(id).expect(429);
      expect(res.body.code).toBe('OTP_THROTTLED');
    }
  });

  it('a partner (vendor) identifier cannot reset, and no OTP is issued to it', async () => {
    const vendor = await prisma.user.findFirstOrThrow({
      where: { type: 'VENDOR', status: 'ACTIVE' },
      select: { id: true, mobile: true, passwordHash: true },
    });
    const before = vendor.passwordHash;
    await prisma.otpChallenge.deleteMany({
      where: { mobile: vendor.mobile, purpose: 'PASSWORD_RESET' },
    });
    await forgot(vendor.mobile).expect(200);
    const rows = await prisma.otpChallenge.findMany({
      where: { mobile: vendor.mobile, purpose: 'PASSWORD_RESET' },
    });
    expect(rows.every((r) => r.userId === null)).toBe(true);
    await reset(vendor.mobile, BYPASS).expect(401);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: vendor.id } })).passwordHash).toBe(
      before,
    );
    await prisma.otpChallenge.deleteMany({
      where: { mobile: vendor.mobile, purpose: 'PASSWORD_RESET' },
    });
  });

  it('a locked or inactive account gets 200 but no usable OTP', async () => {
    const locked = await staff();
    await prisma.user.update({
      where: { id: locked.id },
      data: { lockedUntil: new Date(Date.now() + 600_000) },
    });
    await forgot(locked.identifier).expect(200);
    await reset(locked.identifier, BYPASS).expect(401);
    const inactive = await staff();
    await prisma.user.update({ where: { id: inactive.id }, data: { status: 'DISABLED' } });
    await forgot(inactive.identifier).expect(200);
    await reset(inactive.identifier, BYPASS).expect(401);
  });

  it('second-factor accounts (admin role, or 2FA enabled) cannot self-reset', async () => {
    const admin = await createStaffUser(app, ['ADMIN']);
    created.push(admin.id);
    const flagged = await staff();
    await prisma.user.update({ where: { id: flagged.id }, data: { twoFactorEnabled: true } });
    for (const u of [admin, flagged]) {
      const res = await forgot(u.identifier).expect(200);
      expect(Object.keys(res.body).sort()).toEqual([
        'challengeId',
        'expiresInSec',
        'resendAfterSec',
      ]);
      expect(
        await prisma.otpChallenge.count({ where: { userId: u.id, purpose: 'PASSWORD_RESET' } }),
      ).toBe(0);
      expect(await resetAudit(u.id, 'PASSWORD_RESET_REQUESTED')).toBe(0);
      const r = await reset(u.identifier, BYPASS).expect(401);
      expect(r.body.code).toBe('OTP_INVALID');
    }
    await login(app, admin); // password unchanged
  });

  it('success clears a failed-login lock streak and revokes every session', async () => {
    const u = await staff();
    const s1 = await login(app, u);
    const s2 = await login(app, u);
    await prisma.user.update({ where: { id: u.id }, data: { failedLogins: 3 } });
    await forgot(u.identifier).expect(200);
    await reset(u.identifier, BYPASS).expect(204);
    for (const s of [s1, s2]) {
      await http()
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: s.refreshToken, deviceId: s.deviceId })
        .expect(401);
      await http().get('/api/v1/me').set('Authorization', `Bearer ${s.accessToken}`).expect(401);
    }
    const row = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(row.failedLogins).toBe(0);
    expect(await app.get(PasswordService).verify(row.passwordHash as string, NEW_PASSWORD)).toBe(
      true,
    );
  });

  it('weak new password -> 422 on newPassword and the code is not consumed', async () => {
    const u = await staff();
    await forgot(u.identifier).expect(200);
    for (const weak of ['short1A', 'alllowercase123', 'NOLOWERCASE123']) {
      const res = await reset(u.identifier, BYPASS, weak).expect(422);
      expect(res.body.errors.map((e: { field: string }) => e.field)).toContain('newPassword');
    }
    await reset(u.identifier, BYPASS).expect(204);
  });
});
