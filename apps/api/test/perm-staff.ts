import { randomBytes, randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { Session, TEST_PASSWORD, bearer, login } from './helpers';

export interface StaffOpts {
  name: string;
  roles: string[];
  branchCode?: string;
  scopeType?: 'REGION' | 'ZONE' | 'BRANCH';
  vertical?: 'MARKETING' | 'OPERATIONS' | 'FINANCE';
  managerId?: string;
  levelRank?: number;
}

/** Creates throwaway staff (employee + user + roles) for permission e2e specs; `cleanup` removes them. */
export class PermStaff {
  readonly users: string[] = [];
  readonly employees: string[] = [];
  readonly designations: string[] = [];
  readonly roles: string[] = [];
  constructor(
    private readonly app: INestApplication,
    private readonly prisma: PrismaService,
  ) {}

  async make(o: StaffOpts) {
    const branch = await this.prisma.branch.findFirstOrThrow({
      where: { code: o.branchCode ?? 'MUM' },
    });
    const vertical = await this.prisma.vertical.findFirstOrThrow({
      where: { code: o.vertical ?? 'MARKETING' },
    });
    const level = await this.prisma.level.findFirstOrThrow({ where: { rank: o.levelRank ?? 9 } });
    const sfx = randomBytes(4).toString('hex');
    const d = await this.prisma.designation.create({
      data: { name: `E2E ${o.name} ${sfx}`, levelId: level.id, verticalId: vertical.id },
    });
    this.designations.push(d.id);
    const scopeType = o.scopeType ?? 'BRANCH';
    const emp = await this.prisma.employee.create({
      data: {
        code: `E2E-${sfx}`,
        name: o.name,
        mobile: `918${Math.floor(10000000 + Math.random() * 89999999)}`,
        email: `${sfx}@atol.test`,
        verticalId: vertical.id,
        designationId: d.id,
        homeBranchId: branch.id,
        managerId: o.managerId,
        scopeType,
        scopeId:
          scopeType === 'ZONE'
            ? branch.zoneId
            : scopeType === 'REGION'
              ? branch.regionId
              : branch.id,
      },
    });
    this.employees.push(emp.id);
    const rows = await this.prisma.role.findMany({ where: { code: { in: o.roles } } });
    const u = await this.prisma.user.create({
      data: {
        type: 'STAFF',
        employeeId: emp.id,
        email: emp.email,
        mobile: emp.mobile,
        passwordHash: await this.app.get(PasswordService).hash(TEST_PASSWORD),
        userRoles: { create: rows.map((r) => ({ roleId: r.id })) },
      },
    });
    this.users.push(u.id);
    const session = await login(this.app, {
      identifier: emp.email as string,
      password: TEST_PASSWORD,
    });
    return {
      session,
      userId: u.id,
      employeeId: emp.id,
      branchId: branch.id,
      call: callAs(this.app, session),
    };
  }

  /** A custom role holding exactly these permission codes. */
  async role(codes: string[], dataScope: 'BRANCH' | 'COMPANY' = 'BRANCH') {
    const perms = await this.prisma.permission.findMany({ where: { code: { in: codes } } });
    const code = `T_${randomBytes(4).toString('hex').toUpperCase()}`;
    await this.prisma.role.create({
      data: {
        code,
        name: `e2e ${code}`,
        dataScope,
        isSystem: false,
        rolePermissions: { create: perms.map((p) => ({ permissionId: p.id })) },
      },
    });
    this.roles.push(code);
    return code;
  }

  async cleanup() {
    await this.prisma.user.deleteMany({ where: { id: { in: this.users } } }).catch(() => undefined);
    await this.prisma.employee
      .deleteMany({ where: { id: { in: this.employees } } })
      .catch(() => undefined);
    await this.prisma.designation
      .deleteMany({ where: { id: { in: this.designations } } })
      .catch(() => undefined);
    await this.prisma.role
      .deleteMany({ where: { code: { in: this.roles } } })
      .catch(() => undefined);
  }
}

export function callAs(app: INestApplication, s: Session) {
  const srv = () => app.getHttpServer();
  return {
    get: (p: string) => request(srv()).get(`/api/v1${p}`).set(bearer(s)),
    post: (p: string) =>
      request(srv()).post(`/api/v1${p}`).set(bearer(s)).set('Idempotency-Key', randomUUID()),
    put: (p: string) =>
      request(srv()).put(`/api/v1${p}`).set(bearer(s)).set('Idempotency-Key', randomUUID()),
    patch: (p: string) => request(srv()).patch(`/api/v1${p}`).set(bearer(s)),
    del: (p: string) => request(srv()).delete(`/api/v1${p}`).set(bearer(s)),
  };
}
