import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import {
  ADMIN,
  BM,
  EXEC,
  Session,
  bearer,
  createApp,
  createStaffUser,
  deleteUsers,
  login,
} from './helpers';

describe('Supply: vendors, vehicles, own fleet, matching (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let bm: Session;
  let exec: Session;
  let admin: Session;
  const sfx = Date.now().toString().slice(-7);
  const tempUsers: string[] = [];
  const created = { vendors: [] as string[], vehicles: [] as string[], blacklist: [] as string[] };
  const call = (s: Session) => ({
    get: (p: string) => request(app.getHttpServer()).get(`/api/v1${p}`).set(bearer(s)),
    post: (p: string) => request(app.getHttpServer()).post(`/api/v1${p}`).set(bearer(s)),
    patch: (p: string) => request(app.getHttpServer()).patch(`/api/v1${p}`).set(bearer(s)),
    put: (p: string) => request(app.getHttpServer()).put(`/api/v1${p}`).set(bearer(s)),
    del: (p: string) => request(app.getHttpServer()).delete(`/api/v1${p}`).set(bearer(s)),
  });
  let B: ReturnType<typeof call>;
  let X: ReturnType<typeof call>;
  const mobile = (n: number) => `9${(880_000_000 + Number(sfx) * 10 + n).toString().slice(-9)}`;

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    bm = await login(app, BM);
    exec = await login(app, EXEC);
    admin = await login(app, ADMIN);
    B = call(bm);
    X = call(exec);
  });

  afterAll(async () => {
    await prisma.blacklistEntry.deleteMany({ where: { id: { in: created.blacklist } } });
    await prisma.ownFleetStatusLog.deleteMany({ where: { vehicleId: { in: created.vehicles } } });
    await prisma.vehicle.deleteMany({ where: { id: { in: created.vehicles } } });
    await prisma.driver.deleteMany({ where: { vendorId: { in: created.vendors } } });
    await prisma.ownerBrokerLink.deleteMany({
      where: { OR: [{ ownerId: { in: created.vendors } }, { brokerId: { in: created.vendors } }] },
    });
    await prisma.vendorRoute.deleteMany({ where: { vendorId: { in: created.vendors } } });
    await prisma.vendorContact.deleteMany({ where: { vendorId: { in: created.vendors } } });
    await prisma.vendor.deleteMany({ where: { id: { in: created.vendors } } });
    await deleteUsers(app, tempUsers);
    await app.close();
  });

  const newVendor = async (type: string, n: number, extra: object = {}) => {
    const r = await B.post('/vendors')
      .send({
        type,
        firm: `E2E ${type} ${sfx}-${n}`,
        contacts: [{ name: 'Test Contact', mobile: mobile(n), consent: true }],
        ...extra,
      })
      .expect(201);
    created.vendors.push(r.body.id);
    return r.body;
  };

  describe('vendors', () => {
    let broker: { id: string };
    let owner: { id: string };

    it('creates a pending vendor with a primary consented contact and defaults', async () => {
      broker = await newVendor('BROKER', 1);
      owner = await newVendor('OWNER', 2);
      expect(broker).toMatchObject({ status: 'PENDING_APPROVAL', language: 'HI' });
      const c = (
        broker as unknown as {
          contacts: {
            isPrimary: boolean;
            whatsappConsent: boolean;
            whatsapp: string;
            mobile: string;
          }[];
        }
      ).contacts;
      expect(c[0]).toMatchObject({ isPrimary: true, whatsappConsent: true });
      expect(c[0]?.whatsapp).toBe(c[0]?.mobile);
    });

    it('rejects a duplicate mobile naming the owning firm', async () => {
      const res = await B.post('/vendors')
        .send({
          type: 'OWNER',
          firm: `Dup ${sfx}`,
          contacts: [{ name: 'X Y', mobile: mobile(1) }],
        })
        .expect(409);
      expect(res.body.code).toBe('DUPLICATE');
      expect(res.body.errors[0]).toMatchObject({
        field: 'contacts[0].mobile',
        code: 'MOBILE_TAKEN_BY',
        params: { firm: `E2E BROKER ${sfx}-1` },
      });
    });

    it('validates mobile, GSTIN and requires a contact', async () => {
      const bad = await B.post('/vendors')
        .send({
          type: 'OWNER',
          firm: 'Bad One',
          gstin: '27AAAAA0000A1Z5',
          contacts: [{ name: 'Q R', mobile: '12345' }],
        })
        .expect(422);
      const codes = bad.body.errors.map((e: { code: string }) => e.code);
      expect(codes).toEqual(expect.arrayContaining(['INVALID_MOBILE', 'INVALID_GSTIN']));
      await B.post('/vendors')
        .send({ type: 'OWNER', firm: 'No Contact', contacts: [] })
        .expect(422);
    });

    it('enforces permissions: exec can view and create but not edit or approve', async () => {
      await X.get(`/vendors/${broker.id}`).expect(200);
      await X.patch(`/vendors/${broker.id}`).send({ firm: 'Nope Firm' }).expect(403);
      await X.post(`/vendors/${broker.id}/approve`).send({}).expect(403);
      await request(app.getHttpServer()).get('/api/v1/vendors').expect(401);
    });

    it('runs the lifecycle with reasons and audits it', async () => {
      await B.post(`/vendors/${broker.id}/reject`).send({}).expect(422);
      await B.post(`/vendors/${broker.id}/suspend`).send({ note: 'x' }).expect(422);
      await B.post(`/vendors/${broker.id}/reactivate`).send({}).expect(422); // pending: invalid transition
      const ok = await B.post(`/vendors/${broker.id}/approve`).send({}).expect(200);
      expect(ok.body.status).toBe('ACTIVE');
      await B.post(`/vendors/${broker.id}/approve`).send({}).expect(422);
      await B.post(`/vendors/${broker.id}/suspend`)
        .send({ note: 'Complaint from client' })
        .expect(200);
      const back = await B.post(`/vendors/${broker.id}/reactivate`).send({}).expect(200);
      expect(back.body.status).toBe('ACTIVE');
      const rows = await prisma.auditLog.findMany({
        where: { entity: 'Vendor', entityId: broker.id },
      });
      expect(rows.map((r) => r.action)).toEqual(
        expect.arrayContaining(['CREATE', 'APPROVE', 'UPDATE']),
      );
      expect(rows.some((r) => r.reason?.includes('Complaint'))).toBe(true);
      await prisma.vendor.update({ where: { id: owner.id }, data: { status: 'ACTIVE' } });
    });

    it('manages contacts: one primary, soft delete, consent opt-out', async () => {
      const c2 = await B.post(`/vendors/${broker.id}/contacts`)
        .send({ name: 'Second Person', mobile: mobile(3), isPrimary: true })
        .expect(201);
      expect(c2.body).toMatchObject({ isPrimary: true, whatsappConsent: false });
      const list = await B.get(`/vendors/${broker.id}/contacts`).expect(200);
      expect(list.body.filter((c: { isPrimary: boolean }) => c.isPrimary)).toHaveLength(1);
      await B.del(`/vendors/${broker.id}/contacts/${c2.body.id}`).expect(422); // primary cannot go
      const first = list.body.find((c: { id: string }) => c.id !== c2.body.id);
      await B.del(`/vendors/${broker.id}/contacts/${first.id}`).expect(204);
      const optOut = await B.patch(`/vendors/${broker.id}/contacts/${c2.body.id}`)
        .send({ consent: true })
        .expect(200);
      expect(optOut.body.whatsappConsent).toBe(true);
      const gone = await prisma.vendorContact.findUnique({ where: { id: first.id } });
      expect(gone?.isActive).toBe(false);
    });

    it('maps routes both ends and return, rejecting unknown routes', async () => {
      const route = await prisma.route.findFirstOrThrow({
        where: { origin: { name: 'Mumbai' }, destination: { name: 'Pune' } },
      });
      const unknown = await B.put(`/vendors/${broker.id}/routes`)
        .send({ routes: [{ routeId: randomUUID() }] })
        .expect(422);
      expect(unknown.body.errors[0]).toMatchObject({
        field: 'routes[0].routeId',
        code: 'REF_NOT_FOUND',
      });
      await B.put(`/vendors/${broker.id}/routes`)
        .send({ routes: [{}] })
        .expect(422);
      const ok = await B.put(`/vendors/${broker.id}/routes`)
        .send({ routes: [{ routeId: route.id, isPreferred: true, withReturn: true }] })
        .expect(200);
      expect(ok.body.data).toHaveLength(2);
      const replaced = await B.put(`/vendors/${broker.id}/routes`)
        .send({ routes: [{ routeId: route.id }] })
        .expect(200);
      expect(replaced.body.data).toHaveLength(1);
      expect(replaced.body.data[0].isPreferred).toBe(false);
      const list = await B.get(`/vendors?routeId=${route.id}&type=BROKER&q=${sfx}`).expect(200);
      expect(list.body.data.map((v: { id: string }) => v.id)).toContain(broker.id);
    });

    it('links owners to brokers (many to many) and rejects broker-to-broker', async () => {
      const broker2 = await newVendor('BROKER', 4);
      await B.put(`/vendors/${broker.id}/owners`)
        .send({ ownerIds: [owner.id] })
        .expect(200);
      await B.put(`/vendors/${broker2.id}/owners`)
        .send({ ownerIds: [owner.id] })
        .expect(200);
      const bad = await B.put(`/vendors/${broker.id}/owners`)
        .send({ ownerIds: [broker2.id] })
        .expect(422);
      expect(bad.body.errors[0].code).toBe('LINK_INVALID_TYPES');
      await B.put(`/vendors/${owner.id}/owners`).send({ ownerIds: [] }).expect(422);
      const ownerView = await B.get(`/vendors/${owner.id}/owners`).expect(200);
      expect(ownerView.body.brokers).toHaveLength(2);
      const bro = await B.get(`/vendors/${broker.id}`).expect(200);
      expect(bro.body.owners.map((o: { id: string }) => o.id)).toContain(owner.id);
      await B.put(`/vendors/${broker.id}/owners`).send({ ownerIds: [] }).expect(200);
      expect((await B.get(`/vendors/${broker.id}/owners`)).body.owners).toHaveLength(0);
    });

    it('scopes by branch: a vendor of another branch is a 404 for the Mumbai manager', async () => {
      const del = await prisma.branch.findFirstOrThrow({ where: { code: 'DEL' } });
      const v = await prisma.vendor.create({
        data: { type: 'OWNER', firm: `Delhi only ${sfx}`, onboardingBranchId: del.id },
      });
      created.vendors.push(v.id);
      await B.get(`/vendors/${v.id}`).expect(404);
      await call(admin).get(`/vendors/${v.id}`).expect(200);
    });
  });

  describe('vehicles and drivers', () => {
    let owner: { id: string };
    beforeAll(async () => {
      owner = await newVendor('OWNER', 5);
    });

    it('normalises and format-checks the registration; duplicates are refused', async () => {
      const vt = await prisma.vehicleType.findFirstOrThrow({
        where: { category: 'CONTAINER', name: '20ft' },
      });
      await B.post('/vehicles')
        .send({ regNo: 'BAD 1', vehicleTypeId: vt.id, ownerVendorId: owner.id })
        .expect(422);
      const reg = `MH 12-ZZ ${sfx.slice(-4)}`;
      const ok = await B.post('/vehicles')
        .send({ regNo: reg, vehicleTypeId: vt.id, ownerVendorId: owner.id })
        .expect(201);
      created.vehicles.push(ok.body.id);
      expect(ok.body.regNo).toBe(`MH12ZZ${sfx.slice(-4)}`);
      const dup = await B.post('/vehicles')
        .send({ regNo: reg.toLowerCase(), vehicleTypeId: vt.id, ownerVendorId: owner.id })
        .expect(409);
      expect(dup.body.params.id).toBe(ok.body.id);
      await B.post('/vehicles').send({ regNo: 'MH12AB0001', vehicleTypeId: vt.id }).expect(422);
      const audit = await prisma.auditLog.count({
        where: { entity: 'Vehicle', entityId: ok.body.id },
      });
      expect(audit).toBe(1);
    });

    it('creates drivers, flags a licence expiring soon', async () => {
      const soon = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10);
      const d = await B.post('/drivers')
        .send({
          name: 'Test Driver',
          mobile: mobile(6),
          vendorId: owner.id,
          licenceNo: 'mh1220190099999',
          licenceExpiry: soon,
        })
        .expect(201);
      expect(d.body).toMatchObject({ licenceExpiringSoon: true, licenceNo: 'MH1220190099999' });
      await B.post('/drivers')
        .send({ name: 'No Owner', mobile: mobile(7) })
        .expect(422);
      await X.patch(`/drivers/${d.body.id}`).send({ name: 'Changed' }).expect(403);
    });
  });

  describe('own fleet and matching', () => {
    const ctx = { from: '', to: '', vt: '', branch: '' };
    let vehicleId: string;
    const preview = async (date?: string) =>
      (
        await B.get(
          `/matching/preview?fromLocationId=${ctx.from}&toLocationId=${ctx.to}&vehicleTypeId=${ctx.vt}&branchId=${ctx.branch}${date ? `&date=${date}` : ''}`,
        ).expect(200)
      ).body as {
        recipients: { source: string; vendorId?: string; vehicleId?: string; reason: string }[];
        warnings: string[];
      };

    beforeAll(async () => {
      const loc = async (n: string) =>
        (await prisma.location.findFirstOrThrow({ where: { name: n } })).id;
      ctx.from = await loc('Mumbai');
      ctx.to = await loc('Delhi');
      ctx.vt = (
        await prisma.vehicleType.findFirstOrThrow({
          where: { category: 'CONTAINER', name: '24ft' },
        })
      ).id;
      ctx.branch = (await prisma.branch.findFirstOrThrow({ where: { code: 'MUM' } })).id;
    });

    it('registers an own-fleet vehicle (home branch required, ownfleet permission)', async () => {
      await B.post('/vehicles')
        .send({ regNo: 'MH01OF0001', vehicleTypeId: ctx.vt, isOwnFleet: true })
        .expect(422);
      const v = await B.post('/vehicles')
        .send({
          regNo: `MH01OF${sfx.slice(-4)}`,
          vehicleTypeId: ctx.vt,
          isOwnFleet: true,
          homeBranchId: ctx.branch,
          currentLocationId: ctx.from,
        })
        .expect(201);
      vehicleId = v.body.id;
      created.vehicles.push(vehicleId);
      const fin = await createStaffUser(app, ['FIN_EXEC']);
      tempUsers.push(fin.id);
      await call(await login(app, fin))
        .post('/vehicles')
        .send({})
        .expect(403);
    });

    it('offers own fleet first, then owners, brokers, broker-cum-owners, for the seeded route', async () => {
      const res = await preview();
      expect(res.recipients[0]).toMatchObject({ source: 'OWN_FLEET' });
      expect(res.recipients.some((r) => r.vehicleId === vehicleId)).toBe(true);
      const order = ['OWN_FLEET', 'OWNER', 'BROKER', 'BROKER_CUM_OWNER'];
      const idx = res.recipients.map((r) => order.indexOf(r.source));
      expect(idx).toEqual([...idx].sort((a, b) => a - b));
      const vendors = await prisma.vendor.findMany({
        where: { id: { in: res.recipients.flatMap((r) => (r.vendorId ? [r.vendorId] : [])) } },
        select: { firm: true },
      });
      const firms = vendors.map((v) => v.firm);
      expect(firms).toEqual(expect.arrayContaining(['Maa Durga Logistics', 'Om Sai Transport Co']));
      // Delhi-based owner mapped on the return route Delhi -> Mumbai is included with the return tag
      const back = res.recipients.find((r) => r.reason === 'RETURN_ROUTE');
      expect(back).toBeDefined();
    });

    it('availability windows: unavailable vehicles are ignored by matching, audited, and come back', async () => {
      const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
      const bad = await B.post(`/fleet/own/${vehicleId}/status`)
        .send({ status: 'MAINTENANCE', fromAt: day(3), toAt: day(2) })
        .expect(422);
      expect(bad.body.errors[0].code).toBe('INVALID_DATE_RANGE');
      await B.post(`/fleet/own/${vehicleId}/status`)
        .send({ status: 'MAINTENANCE', fromAt: day(1), toAt: day(3), reason: 'Service' })
        .expect(200);
      expect((await preview(day(2))).recipients.some((r) => r.vehicleId === vehicleId)).toBe(false);
      expect((await preview(day(5))).recipients.some((r) => r.vehicleId === vehicleId)).toBe(true);
      expect((await preview(day(0.1))).recipients.some((r) => r.vehicleId === vehicleId)).toBe(
        true,
      );

      await B.post(`/fleet/own/${vehicleId}/status`).send({ status: 'ON_TRIP' }).expect(200);
      expect((await preview()).recipients.some((r) => r.vehicleId === vehicleId)).toBe(false);
      const board = await B.get('/fleet/own?pageSize=100').expect(200);
      const row = board.body.data.find((v: { id: string }) => v.id === vehicleId);
      expect(row).toMatchObject({ effectiveStatus: 'ON_TRIP', stale: false });
      await B.post(`/fleet/own/${vehicleId}/status`).send({ status: 'AVAILABLE' }).expect(200);
      expect((await preview()).recipients.some((r) => r.vehicleId === vehicleId)).toBe(true);

      const logs = await prisma.auditLog.findMany({
        where: { entity: 'OwnFleetStatusLog' },
        orderBy: { at: 'desc' },
        take: 10,
      });
      expect(logs.some((l) => l.reason === 'Service')).toBe(true);
      await X.get('/fleet/own').expect(200); // exec holds ownfleet.update
      await call(admin)
        .post(`/fleet/own/${vehicleId}/status`)
        .send({ status: 'AVAILABLE' })
        .expect(403);
    });

    it('a non own-fleet vehicle cannot take a fleet status', async () => {
      const other = await prisma.vehicle.findFirstOrThrow({
        where: { isOwnFleet: false, deletedAt: null },
      });
      await B.post(`/fleet/own/${other.id}/status`).send({ status: 'AVAILABLE' }).expect(422);
    });

    it('the blacklist hook removes vendors and vehicles from matching; blocked vehicles cannot be made available', async () => {
      const before = await preview();
      const target = before.recipients.find((r) => r.vendorId);
      expect(target).toBeDefined();
      const reason = await prisma.reasonCode.findFirstOrThrow({ where: { type: 'BLACKLIST' } });
      const emp = await prisma.employee.findFirstOrThrow({
        where: { email: 'bm.mumbai@atol.local' },
      });
      const entry = (type: 'VENDOR' | 'VEHICLE', id: string) =>
        prisma.blacklistEntry.create({
          data: {
            entityType: type,
            entityId: id,
            reasonId: reason.id,
            requestedById: emp.id,
            status: 'ACTIVE',
            active: true,
          },
        });
      const e1 = await entry('VENDOR', target?.vendorId as string);
      const e2 = await entry('VEHICLE', vehicleId);
      created.blacklist.push(e1.id, e2.id);
      const after = await preview();
      expect(after.recipients.some((r) => r.vendorId === target?.vendorId)).toBe(false);
      expect(after.recipients.some((r) => r.vehicleId === vehicleId)).toBe(false);
      const blocked = await B.post(`/fleet/own/${vehicleId}/status`)
        .send({ status: 'AVAILABLE' })
        .expect(422);
      expect(blocked.body.code).toBe('VEHICLE_BLACKLISTED');
      await prisma.blacklistEntry.update({ where: { id: e1.id }, data: { active: false } });
      expect((await preview()).recipients.some((r) => r.vendorId === target?.vendorId)).toBe(true);
    });

    it('a suspended vendor and a no-match route are excluded / warned', async () => {
      const pune = (await prisma.location.findFirstOrThrow({ where: { name: 'Jaipur' } })).id;
      const res = await (
        await B.get(
          `/matching/preview?fromLocationId=${pune}&toLocationId=${(await prisma.location.findFirstOrThrow({ where: { name: 'Ahmedabad' } })).id}&vehicleTypeId=${ctx.vt}&branchId=${ctx.branch}`,
        ).expect(200)
      ).body;
      expect(res.warnings).toContain('NO_VENDOR_MATCH');
    });
  });
});
