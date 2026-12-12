import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/sort';
import { AppException, RawFieldError } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { registerScopeRule, ScopeService } from '../../common/scope';
import { normalizeGstin, normalizeMobile } from '../../common/validation/indian-formats';
import {
  ClientContactInputDto,
  ClientListQueryDto,
  CreateClientDto,
  UpdateClientContactDto,
  UpdateClientDto,
} from './dto/masters.dto';
import { LIST_CAP } from '../../common/dto/query-caps';

/**
 * `outstandingPaise` is the confidential field group `outstanding`: the global FieldMaskInterceptor
 * (src/common/field-mask) removes it from responses for roles without the group, so it is selected here.
 */
const CLIENT_SELECT_PUBLIC = {
  id: true,
  name: true,
  code: true,
  gstin: true,
  cityId: true,
  accountOwnerId: true,
  defaultLanguage: true,
  outstandingPaise: true,
  outstandingSyncedAt: true,
  createdAt: true,
  updatedAt: true,
  isActive: true,
  city: { select: { id: true, name: true, state: true } },
  accountOwner: { select: { id: true, name: true } },
} satisfies Prisma.ClientSelect;

/** BigInt is not JSON-serialisable; paise amounts stay far below 2^53. */
const plain = <T extends { outstandingPaise: bigint | null }>(c: T) => ({
  ...c,
  outstandingPaise: c.outstandingPaise === null ? null : Number(c.outstandingPaise),
});

// Marketing scope (US-M02-06): own clients (OWN), the team's (TEAM), the owner's branch (BRANCH/REGION/ZONE).
registerScopeRule('Client', {
  owner: 'accountOwnerId',
  branch: 'accountOwner.homeBranchId',
  vertical: 'accountOwner.verticalId',
});

@Injectable()
export class ClientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly scope: ScopeService,
  ) {}

  private invalid(...errors: RawFieldError[]): AppException {
    return new AppException('VALIDATION_FAILED', undefined, { errors });
  }

  async list(q: ClientListQueryDto, user: AuthUser): Promise<Page<unknown>> {
    const and: Prisma.ClientWhereInput[] = [{ deletedAt: null }];
    if (q.q) {
      and.push({
        OR: [
          { name: { contains: q.q, mode: 'insensitive' } },
          { code: { contains: q.q, mode: 'insensitive' } },
          { gstin: { contains: q.q.toUpperCase() } },
        ],
      });
    }
    if (q.accountOwnerId) and.push({ accountOwnerId: q.accountOwnerId });
    if (q.cityId) and.push({ cityId: q.cityId });
    if (q.isActive !== undefined) and.push({ isActive: q.isActive });
    const where = await this.scope.scoped<Prisma.ClientWhereInput>(user, 'Client', { AND: and });
    const orderBy = parseSort(q.sort, ['name', 'code', 'createdAt'], [{ name: 'asc' }]);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.client.findMany({
        where,
        orderBy,
        ...toSkipTake(q),
        select: CLIENT_SELECT_PUBLIC,
      }),
      this.prisma.client.count({ where }),
    ]);
    return toPage(rows.map(plain), total, q);
  }

  async get(id: string, user: AuthUser) {
    const c = await this.scope.requireVisible(
      user,
      'Client',
      (where) =>
        this.prisma.client.findFirst({
          where: where as Prisma.ClientWhereInput,
          select: {
            ...CLIENT_SELECT_PUBLIC,
            clientContacts: { orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }] },
          },
        }),
      { id, deletedAt: null },
    );
    return plain(c);
  }

  /** The account owner must be an active Marketing employee (R-44, ATOL-214). */
  private async assertOwner(id: string, field = 'accountOwnerId'): Promise<void> {
    const e = await this.prisma.employee.findFirst({
      where: { id, deletedAt: null },
      select: { isActive: true, status: true, vertical: { select: { code: true } } },
    });
    if (!e) throw this.invalid({ field, code: 'REF_NOT_FOUND' });
    if (!e.isActive || e.status === 'EXITED' || e.status === 'INACTIVE')
      throw this.invalid({ field, code: 'REF_INACTIVE' });
    if (e.vertical.code !== 'MARKETING') throw this.invalid({ field, code: 'NOT_MARKETING' });
  }

  private async assertCity(id: string): Promise<void> {
    const l = await this.prisma.location.findUnique({ where: { id }, select: { isActive: true } });
    if (!l) throw this.invalid({ field: 'cityId', code: 'REF_NOT_FOUND' });
    if (!l.isActive) throw this.invalid({ field: 'cityId', code: 'REF_INACTIVE' });
  }

  private contactData(c: ClientContactInputDto, userId: string) {
    const mobile = c.mobile ? normalizeMobile(c.mobile) : null;
    return {
      name: c.name,
      mobile,
      email: c.email ?? null,
      isPrimary: !!c.isPrimary,
      createdBy: userId,
    };
  }

  /** Own / team data scope (Marketing "S (own clients)", doc 03): such a caller can only own the clients they create. */
  private isOwnScoped(user: AuthUser): boolean {
    return (
      user.type === 'STAFF' &&
      !user.scope.company &&
      (user.scope.scope === 'OWN' || user.scope.scope === 'TEAM')
    );
  }

  async create(rawDto: CreateClientDto, user: AuthUser) {
    // G7: an own-scoped creator is always the account owner (otherwise the client would be invisible to them)
    const dto = this.isOwnScoped(user)
      ? { ...rawDto, accountOwnerId: user.employeeId ?? rawDto.accountOwnerId }
      : rawDto;
    if (this.isOwnScoped(user) && !user.employeeId) throw new AppException('FORBIDDEN');
    if (dto.accountOwnerId) await this.assertOwner(dto.accountOwnerId);
    if (dto.cityId) await this.assertCity(dto.cityId);
    const gstin = dto.gstin ? (normalizeGstin(dto.gstin) as string) : undefined;
    if (gstin) await this.assertGstinFree(gstin);
    if (dto.code) await this.assertCodeFree(dto.code);

    if (!dto.confirmDuplicate) {
      const same = await this.prisma.client.findFirst({
        where: {
          deletedAt: null,
          name: { equals: dto.name, mode: 'insensitive' },
          cityId: dto.cityId ?? null,
        },
        select: { id: true, name: true },
      });
      if (same) throw new AppException('SIMILAR_EXISTS', { existing: same.name, id: same.id });
    }
    const contacts = dto.contacts ?? [];
    if (contacts.length && !contacts.some((c) => c.isPrimary))
      (contacts[0] as ClientContactInputDto).isPrimary = true;
    if (contacts.filter((c) => c.isPrimary).length > 1)
      throw this.invalid({ field: 'contacts', code: 'INVALID_FORMAT' });
    const bad = contacts.flatMap((c, i) =>
      c.mobile && !normalizeMobile(c.mobile)
        ? [{ field: `contacts[${i}].mobile`, code: 'INVALID_MOBILE' }]
        : [],
    );
    if (bad.length) throw this.invalid(...bad);

    const created = await this.prisma.audited.client.create({
      data: {
        name: dto.name,
        code: dto.code,
        gstin,
        cityId: dto.cityId,
        accountOwnerId: dto.accountOwnerId,
        defaultLanguage: dto.defaultLanguage ?? 'EN',
        createdBy: user.id,
        clientContacts: { create: contacts.map((c) => this.contactData(c, user.id)) },
      },
      select: { id: true },
    });
    return this.get(created.id, user);
  }

  private async assertGstinFree(gstin: string, exceptId?: string) {
    const dup = await this.prisma.client.findFirst({
      where: { gstin, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true, name: true },
    });
    if (dup)
      throw new AppException(
        'DUPLICATE',
        { existing: dup.name, id: dup.id },
        { errors: [{ field: 'gstin', code: 'UNIQUE' }] },
      );
  }

  private async assertCodeFree(code: string, exceptId?: string) {
    const dup = await this.prisma.client.findFirst({
      where: { code, ...(exceptId ? { id: { not: exceptId } } : {}) },
      select: { id: true, name: true },
    });
    if (dup)
      throw new AppException(
        'DUPLICATE',
        { existing: dup.name, id: dup.id },
        { errors: [{ field: 'code', code: 'UNIQUE' }] },
      );
  }

  async update(id: string, dto: UpdateClientDto, user: AuthUser) {
    const current = await this.get(id, user);
    // G7: an own-scoped editor may take a client over for themselves, never hand it to someone else
    if (
      this.isOwnScoped(user) &&
      dto.accountOwnerId !== undefined &&
      dto.accountOwnerId !== user.employeeId &&
      dto.accountOwnerId !== (current as { accountOwnerId?: string | null }).accountOwnerId
    )
      throw new AppException('FORBIDDEN');
    if (dto.accountOwnerId) await this.assertOwner(dto.accountOwnerId);
    if (dto.cityId) await this.assertCity(dto.cityId);
    let gstin: string | null | undefined;
    if (dto.gstin !== undefined) {
      gstin = dto.gstin ? (normalizeGstin(dto.gstin) as string) : null;
      if (gstin && gstin !== current.gstin) await this.assertGstinFree(gstin, id);
    }
    if (dto.code && dto.code !== current.code) await this.assertCodeFree(dto.code, id);
    // TODO(M18): changing the account owner reassigns open email threads by rule.
    await this.prisma.audited.client.update({
      where: { id },
      data: {
        name: dto.name,
        code: dto.code,
        cityId: dto.cityId,
        accountOwnerId: dto.accountOwnerId,
        defaultLanguage: dto.defaultLanguage,
        isActive: dto.isActive,
        ...(gstin !== undefined ? { gstin } : {}),
      },
    });
    return this.get(id, user);
  }

  // ------------------------------------------------------------------ contacts
  private async ensureClient(clientId: string, user: AuthUser) {
    await this.scope.requireVisible(
      user,
      'Client',
      (where) =>
        this.prisma.client.findFirst({
          where: where as Prisma.ClientWhereInput,
          select: { id: true },
        }),
      { id: clientId, deletedAt: null },
    );
  }

  async listContacts(clientId: string, user: AuthUser) {
    await this.ensureClient(clientId, user);
    return this.prisma.clientContact.findMany({
      take: LIST_CAP,
      where: { clientId },
      orderBy: [{ isPrimary: 'desc' }, { name: 'asc' }],
    });
  }

  /** Keeps exactly one primary contact per client in the same transaction. */
  private async writeContact(
    clientId: string,
    user: AuthUser,
    contactId: string | null,
    data: { name?: string; mobile?: string | null; email?: string | null; isPrimary?: boolean },
  ) {
    return this.prisma.$transaction(async (tx) => {
      const before = contactId
        ? await tx.clientContact.findUnique({ where: { id: contactId } })
        : null;
      const count = await tx.clientContact.count({ where: { clientId } });
      const makePrimary = data.isPrimary === true || (!contactId && count === 0);
      if (makePrimary) {
        await tx.clientContact.updateMany({
          where: { clientId, isPrimary: true, ...(contactId ? { id: { not: contactId } } : {}) },
          data: { isPrimary: false },
        });
      }
      const row = contactId
        ? await tx.clientContact.update({
            where: { id: contactId },
            data: { ...data, ...(makePrimary ? { isPrimary: true } : {}) },
          })
        : await tx.clientContact.create({
            data: {
              clientId,
              name: data.name as string,
              mobile: data.mobile ?? null,
              email: data.email ?? null,
              isPrimary: makePrimary,
              createdBy: user.id,
            },
          });
      await this.audit.record(
        {
          action: contactId ? 'UPDATE' : 'CREATE',
          entity: 'ClientContact',
          entityId: row.id,
          before,
          after: row,
        },
        tx,
      );
      return row;
    });
  }

  async addContact(clientId: string, dto: ClientContactInputDto, user: AuthUser) {
    await this.ensureClient(clientId, user);
    return this.writeContact(clientId, user, null, {
      name: dto.name,
      mobile: dto.mobile ? normalizeMobile(dto.mobile) : null,
      email: dto.email ?? null,
      isPrimary: dto.isPrimary,
    });
  }

  async updateContact(
    clientId: string,
    contactId: string,
    dto: UpdateClientContactDto,
    user: AuthUser,
  ) {
    await this.ensureClient(clientId, user);
    const c = await this.prisma.clientContact.findFirst({ where: { id: contactId, clientId } });
    if (!c) throw new AppException('NOT_FOUND');
    return this.writeContact(clientId, user, contactId, {
      name: dto.name,
      mobile:
        dto.mobile === undefined ? undefined : dto.mobile ? normalizeMobile(dto.mobile) : null,
      email: dto.email,
      isPrimary: dto.isPrimary,
    });
  }

  /** A contact referenced by an enquiry is part of history and cannot be removed. */
  async removeContact(clientId: string, contactId: string, user: AuthUser): Promise<void> {
    await this.ensureClient(clientId, user);
    const c = await this.prisma.clientContact.findFirst({ where: { id: contactId, clientId } });
    if (!c) throw new AppException('NOT_FOUND');
    const used = await this.prisma.enquiry.count({ where: { clientContactId: contactId } });
    if (used) throw new AppException('DEPENDENCIES_EXIST', { entity: 'enquiries', count: used });
    await this.prisma.audited.clientContact.delete({ where: { id: contactId } });
    if (c.isPrimary) {
      const next = await this.prisma.clientContact.findFirst({
        where: { clientId },
        orderBy: { createdAt: 'asc' },
      });
      if (next)
        await this.prisma.audited.clientContact.update({
          where: { id: next.id },
          data: { isPrimary: true },
        });
    }
  }
}
