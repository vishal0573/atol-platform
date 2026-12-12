import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { SecretBox } from '../src/modules/email/secret-box';
import {
  EXEC,
  TEST_PASSWORD,
  bearer,
  createApp,
  createStaffUser,
  deleteUsers,
  login,
} from './helpers';

/** D-113: reveal of a stored mailbox password needs the caller's own password; audited; never cached; throttled 5 per 10 minutes. */
describe('mailbox secret reveal (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const userIds: string[] = [];
  const addresses = [`reveal-imap@atol.local`, `reveal-zoho@atol.local`];
  let imapId: string;
  let zohoId: string;
  let adminToken: ReturnType<typeof bearer>;
  const url = (id: string) => `/api/v1/email/accounts/${id}/reveal-secret`;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    const u = await createStaffUser(app, ['ADMIN']);
    userIds.push(u.id);
    adminToken = bearer(await login(app, u));
    await prisma.emailAccount.deleteMany({ where: { address: { in: addresses } } });
    imapId = (
      await prisma.emailAccount.create({
        data: {
          address: addresses[0]!,
          provider: 'IMAP_SMTP',
          imapHost: 'imap.test',
          smtpHost: 'smtp.test',
          passwordEnc: app.get(SecretBox).encrypt('mailbox-pass-xyz'),
        },
      })
    ).id;
    zohoId = (
      await prisma.emailAccount.create({
        data: { address: addresses[1]!, provider: 'ZOHO_API', accessTokenEnc: 'k1:a:b:c' },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.emailAccount.deleteMany({ where: { address: { in: addresses } } });
    await deleteUsers(app, userIds);
    await app.close();
  });

  it('wrong password -> 422 REAUTH_FAILED and the failure counts toward lockout', async () => {
    const res = await request(app.getHttpServer())
      .post(url(imapId))
      .set(adminToken)
      .send({ currentPassword: 'not-it' })
      .expect(422);
    expect(res.body.code).toBe('REAUTH_FAILED');
    expect(JSON.stringify(res.body)).not.toContain('mailbox-pass-xyz');
    const u = await prisma.user.findUniqueOrThrow({ where: { id: userIds[0]! } });
    expect(u.failedLogins).toBeGreaterThanOrEqual(1);
  });

  it('right password -> secret, no-store, audited without the secret', async () => {
    const res = await request(app.getHttpServer())
      .post(url(imapId))
      .set(adminToken)
      .send({ currentPassword: TEST_PASSWORD })
      .expect(200);
    expect(res.body).toEqual({ secret: 'mailbox-pass-xyz' });
    expect(res.headers['cache-control']).toContain('no-store');
    const log = await prisma.auditLog.findFirst({
      where: { entity: 'EmailAccount', entityId: imapId, reason: 'REVEAL_SECRET' },
    });
    expect(log?.actorId).toBe(userIds[0]);
    expect(JSON.stringify(log)).not.toContain('mailbox-pass-xyz');
    expect(JSON.stringify(log)).not.toContain(TEST_PASSWORD);
  });

  it('OAuth mailbox -> 422 SECRET_NOT_REVEALABLE', async () => {
    const res = await request(app.getHttpServer())
      .post(url(zohoId))
      .set(adminToken)
      .send({ currentPassword: TEST_PASSWORD })
      .expect(422);
    expect(res.body.code).toBe('SECRET_NOT_REVEALABLE');
  });

  it('needs email.connect and a session', async () => {
    const exec = await login(app, EXEC);
    await request(app.getHttpServer())
      .post(url(imapId))
      .set(bearer(exec))
      .send({ currentPassword: 'Demo@12345' })
      .expect(403);
    await request(app.getHttpServer()).post(url(imapId)).send({ currentPassword: 'x' }).expect(401);
  });
});
