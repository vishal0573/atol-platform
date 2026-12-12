import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { FileStoreService } from '../src/modules/files/file-store.service';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ADMIN, bearer, createApp, createStaffUser, deleteUsers, login } from './helpers';

describe('Account deletion (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const userIds: string[] = [];
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
  });
  afterAll(async () => {
    await prisma.accountDeletionRequest.deleteMany({ where: { userId: { in: userIds } } });
    await deleteUsers(app, userIds);
    await app.close();
  });

  const fresh = async (roles = ['OPS_EXEC']) => {
    const u = await createStaffUser(app, roles);
    userIds.push(u.id);
    return u;
  };

  it('requires authentication', async () => {
    await http().post('/api/v1/me/account-deletion').send({}).expect(401);
    await http().get('/api/v1/admin/account-deletion-requests').expect(401);
  });

  it('request is idempotent, readable and cancellable; a new one can follow', async () => {
    const u = await fresh();
    const s = await login(app, u);
    await http().get('/api/v1/me/account-deletion').set(bearer(s)).expect(204);

    const a = await http()
      .post('/api/v1/me/account-deletion')
      .set(bearer(s))
      .send({ reason: 'Not using the app' })
      .expect(201);
    expect(a.body).toEqual({
      id: expect.any(String),
      status: 'REQUESTED',
      requestedAt: expect.any(String),
    });
    const b = await http().post('/api/v1/me/account-deletion').set(bearer(s)).send({}).expect(200);
    expect(b.body.id).toBe(a.body.id);

    const got = await http().get('/api/v1/me/account-deletion').set(bearer(s)).expect(200);
    expect(got.body).toMatchObject({
      id: a.body.id,
      status: 'REQUESTED',
      reason: 'Not using the app',
    });

    await http()
      .post('/api/v1/me/account-deletion')
      .set(bearer(s))
      .send({ reason: 'x'.repeat(501) })
      .expect(422);

    await http().delete('/api/v1/me/account-deletion').set(bearer(s)).expect(204);
    await http().delete('/api/v1/me/account-deletion').set(bearer(s)).expect(404);
    const after = await http().get('/api/v1/me/account-deletion').set(bearer(s)).expect(200);
    expect(after.body.status).toBe('CANCELLED');

    const again = await http()
      .post('/api/v1/me/account-deletion')
      .set(bearer(s))
      .send({})
      .expect(201);
    expect(again.body.id).not.toBe(a.body.id);

    const audit = await prisma.auditLog.findMany({
      where: { entity: 'AccountDeletionRequest', entityId: { in: [a.body.id, again.body.id] } },
    });
    expect(audit.map((x) => x.reason).sort()).toEqual([
      'ACCOUNT_DELETION_CANCELLED',
      'ACCOUNT_DELETION_REQUESTED',
      'ACCOUNT_DELETION_REQUESTED',
    ]);
  });

  it('admin endpoints are permission-guarded', async () => {
    const u = await fresh();
    const s = await login(app, u);
    await http().get('/api/v1/admin/account-deletion-requests').set(bearer(s)).expect(403);
    await http()
      .post('/api/v1/admin/account-deletion-requests/00000000-0000-4000-8000-000000000000/complete')
      .set(bearer(s))
      .send({})
      .expect(403);
  });

  it('admin completes: user deactivated, sessions revoked, personal data anonymised, history kept', async () => {
    const u = await fresh();
    const s = await login(app, u);
    const reqRes = await http()
      .post('/api/v1/me/account-deletion')
      .set(bearer(s))
      .send({})
      .expect(201);
    const admin = await login(app, ADMIN);

    const list = await http()
      .get('/api/v1/admin/account-deletion-requests?status=REQUESTED&pageSize=100')
      .set(bearer(admin))
      .expect(200);
    const row = list.body.data.find((r: { id: string }) => r.id === reqRes.body.id);
    expect(row).toMatchObject({ status: 'REQUESTED', user: { id: u.id, status: 'ACTIVE' } });
    expect(list.body.meta).toBeDefined();

    const done = await http()
      .post(`/api/v1/admin/account-deletion-requests/${reqRes.body.id}/complete`)
      .set(bearer(admin))
      .send({ note: 'Verified by phone' })
      .expect(200);
    expect(done.body).toMatchObject({ id: reqRes.body.id, status: 'COMPLETED' });

    const user = await prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    expect(user.status).toBe('DISABLED');
    expect(user.email).toBeNull();
    expect(user.passwordHash).toBeNull();
    expect(user.mobile).toMatch(/^del[0-9a-f]{12}$/);
    expect(await prisma.refreshToken.count({ where: { userId: u.id, revokedAt: null } })).toBe(0);
    expect(await prisma.device.count({ where: { userId: u.id, revokedAt: null } })).toBe(0);
    await http().get('/api/v1/me/account-deletion').set(bearer(s)).expect(401);
    await http()
      .post('/api/v1/auth/login')
      .send({
        identifier: u.identifier,
        password: u.password,
        deviceId: 'd1',
        platform: 'WEB',
        appFlavor: 'web',
      })
      .expect(401);

    // the request and its audit trail survive; cannot process twice
    const kept = await prisma.accountDeletionRequest.findUniqueOrThrow({
      where: { id: reqRes.body.id },
    });
    expect(kept).toMatchObject({ status: 'COMPLETED', note: 'Verified by phone' });
    expect(kept.processedById).not.toBeNull();
    const audit = await prisma.auditLog.findFirst({
      where: {
        entity: 'AccountDeletionRequest',
        entityId: reqRes.body.id,
        reason: 'ACCOUNT_DELETION_COMPLETED',
      },
    });
    expect(audit).not.toBeNull();
    await http()
      .post(`/api/v1/admin/account-deletion-requests/${reqRes.body.id}/complete`)
      .set(bearer(admin))
      .send({})
      .expect(422);
  });

  it('completing removes personal files and keeps business documents', async () => {
    const u = await fresh();
    const s = await login(app, u);
    const store = app.get(FileStoreService);
    const root = resolve(app.get(ConfigService).get<string>('STORAGE_LOCAL_ROOT')!);
    const save = (fileKind: 'ATTACHMENT' | 'VENDOR_DOC', entityType: string, entityId?: string) =>
      store.save({
        buffer: Buffer.from('%PDF-1.4 test'),
        fileName: 'x.pdf',
        kind: 'pdf',
        fileKind,
        folder: 'docs',
        entityType,
        entityId,
        createdBy: u.id,
      });
    const photo = await save('ATTACHMENT', 'User', u.id);
    const kyc = await save('VENDOR_DOC', 'Document');
    const rc = await save('VENDOR_DOC', 'Document');
    const other = await save('VENDOR_DOC', 'Document');
    // give the user an employee record so a document can be "their own" (D-112)
    const exe = await prisma.employee.findUniqueOrThrow({
      where: { email: 'exec.mumbai@atol.local' },
    });
    const emp = await prisma.employee.create({
      data: {
        code: `E2E-DEL-${u.id.slice(0, 8)}`,
        name: 'Deletion Test',
        mobile: `917${Math.floor(10000000 + Math.random() * 89999999)}`,
        verticalId: exe.verticalId,
        designationId: exe.designationId,
        scopeType: 'BRANCH',
        scopeId: exe.scopeId,
        homeBranchId: exe.homeBranchId,
      },
    });
    await prisma.user.update({ where: { id: u.id }, data: { employeeId: emp.id } });
    const employeeId = emp.id;
    const mk = (fileId: string, docType: string, ownerEmployeeId: string | null) =>
      prisma.document.create({
        data: { fileId, docType, title: 'T', uploadedById: u.id, ownerEmployeeId, createdBy: u.id },
      });
    const kycDoc = await mk(kyc.id, 'KYC', employeeId); // the person's own paper
    const rcDoc = await mk(rc.id, 'RC', null); // business document
    await mk(other.id, 'DL', null); // a licence this staff member only uploaded for someone else
    expect(existsSync(resolve(root, photo.storageKey))).toBe(true);

    const r = await http().post('/api/v1/me/account-deletion').set(bearer(s)).send({}).expect(201);
    const admin = await login(app, ADMIN);
    await http()
      .post(`/api/v1/admin/account-deletion-requests/${r.body.id}/complete`)
      .set(bearer(admin))
      .send({})
      .expect(200);

    const files = await prisma.fileObject.findMany({
      where: { id: { in: [photo.id, kyc.id, rc.id, other.id] } },
    });
    const del = (id: string) => files.find((f) => f.id === id)!.deletedAt;
    expect(del(photo.id)).not.toBeNull();
    expect(del(kyc.id)).not.toBeNull();
    expect(del(rc.id)).toBeNull();
    expect(del(other.id)).toBeNull();
    expect(existsSync(resolve(root, photo.storageKey))).toBe(false);
    expect(existsSync(resolve(root, kyc.storageKey))).toBe(false);
    expect(existsSync(resolve(root, rc.storageKey))).toBe(true);
    expect(
      (await prisma.document.findUniqueOrThrow({ where: { id: kycDoc.id } })).archivedAt,
    ).not.toBeNull();
    expect(
      (await prisma.document.findUniqueOrThrow({ where: { id: rcDoc.id } })).archivedAt,
    ).toBeNull();
    const audit = await prisma.auditLog.findFirst({
      where: {
        entity: 'AccountDeletionRequest',
        entityId: r.body.id,
        reason: 'ACCOUNT_DELETION_COMPLETED',
      },
    });
    expect(JSON.stringify(audit?.after)).toContain('"personalFilesRemoved":2');

    await store.removeBytes(rc.storageKey);
    await prisma.document.deleteMany({ where: { id: { in: [kycDoc.id, rcDoc.id] } } });
    await prisma.fileObject.deleteMany({ where: { id: { in: [photo.id, kyc.id, rc.id] } } });
  });

  it('admin rejects with a note (required) and the user may ask again', async () => {
    const u = await fresh();
    const s = await login(app, u);
    const r = await http().post('/api/v1/me/account-deletion').set(bearer(s)).send({}).expect(201);
    const admin = await login(app, ADMIN);
    await http()
      .post(`/api/v1/admin/account-deletion-requests/${r.body.id}/reject`)
      .set(bearer(admin))
      .send({})
      .expect(422);
    await http()
      .post(`/api/v1/admin/account-deletion-requests/${r.body.id}/reject`)
      .set(bearer(admin))
      .send({ note: 'Open dues' })
      .expect(200);
    const mine = await http().get('/api/v1/me/account-deletion').set(bearer(s)).expect(200);
    expect(mine.body).toMatchObject({ status: 'REJECTED', note: 'Open dues' });
    await http().delete('/api/v1/me/account-deletion').set(bearer(s)).expect(404);
    await http().post('/api/v1/me/account-deletion').set(bearer(s)).send({}).expect(201);
  });

  it('an administrator cannot process their own request', async () => {
    const admin = await login(app, ADMIN);
    const r = await http()
      .post('/api/v1/me/account-deletion')
      .set(bearer(admin))
      .send({})
      .expect(201);
    await http()
      .post(`/api/v1/admin/account-deletion-requests/${r.body.id}/complete`)
      .set(bearer(admin))
      .send({})
      .expect(403);
    await http().delete('/api/v1/me/account-deletion').set(bearer(admin)).expect(204);
  });
});
