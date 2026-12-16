import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { parseSort } from '../../common/dto/sort';
import { AppException, RawFieldError } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { registerScopeRule, ScopeService } from '../../common/scope';
import { normalizeGstin, normalizeMobile } from '../../common/validation/indian-formats';
import { BlacklistLookupService } from './blacklist-lookup.service';
import { hasConsent } from './domain/consent';
import {
  nextVendorStatus,
  REASON_REQUIRED,
  VendorAction,
  VendorStatusName,
} from './domain/vendor-lifecycle';
import {
  CreateVendorDto,
  PutVendorOwnersDto,
  PutVendorRoutesDto,
  UpdateVendorContactDto,
  UpdateVendorDto,
  VendorActionDto,
  VendorContactInputDto,
  VendorListQueryDto,
} from './dto/supply.dto';
import { LIST_CAP } from '../../common/dto/query-caps';
import { vendorRatings } from './vendor-rating.query';

// Master list is branch-scoped by onboarding branch (doc 03). Eligible vendors of live requirements are exposed
// through the requirement's recipients endpoint (R-27), not through this list.
registerScopeRule('Vendor', { branch: 'onboardingBranchId', vendor: 'id' });

const contactOrder = [{ isPrimary: 'desc' as const }, { name: 'asc' as const }];

const presentContact = <T extends { waOptInAt: Date | null; waOptOutAt: Date | null }>(c: T) => ({
  ...c,
  whatsappConsent: hasConsent(c),
});

interface WantedRoute {
  routeId: string | null;
  originRegionId: string | null;
  destRegionId: string | null;
  vehicleTypeIds: string[];
  approvedBranchId: string | null;
  isPreferred: boolean;
}
const routeKey = (w: Pick<WantedRoute, 'routeId' | 'originRegionId' | 'destRegionId'>) =>
  `${w.routeId ?? ''}|${w.originRegionId ?? ''}|${w.destRegionId ?? ''}`;

@Injectable()
export class VendorsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly scope: ScopeService,
    private readonly blacklist: BlacklistLookupService,
    private readonly notifications: NotificationsService,
  ) {}

  private invalid(...errors: RawFieldError[]): AppException {
    return new AppException('VALIDATION_FAILED', undefined, { errors });
  }

  // ------------------------------------------------------------------ queries
  async list(q: VendorListQueryDto, user: AuthUser): Promise<Page<unknown>> {
    const and: Prisma.VendorWhereInput[] = [{ deletedAt: null }];
    if (q.q) {
      const mobile = normalizeMobile(q.q);
      and.push({
        OR: [
          { firm: { contains: q.q, mode: 'insensitive' } },
          { gstin: { contains: q.q.toUpperCase() } },
          { vendorContacts: { some: { name: { contains: q.q, mode: 'insensitive' } } } },
          ...(mobile ? [{ vendorContacts: { some: { mobile } } }] : []),
        ],
      });
    }
    if (q.type) and.push({ type: q.type });
    if (q.status) and.push({ status: q.status });
    if (q.appStatus) and.push({ appStatus: q.appStatus });
    if (q.baseLocationId) and.push({ baseLocationId: q.baseLocationId });
    if (q.routeId) and.push({ vendorRoutes: { some: { routeId: q.routeId, isActive: true } } });
    const where = await this.scope.scoped<Prisma.VendorWhereInput>(user, 'Vendor', { AND: and });
    const orderBy = parseSort(q.sort, ['firm', 'createdAt', 'score', 'status'], [{ firm: 'asc' }]);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.vendor.findMany({
        where,
        orderBy,
        ...toSkipTake(q),
        include: {
          baseLocation: { select: { id: true, name: true, state: true } },
          vendorContacts: { where: { isActive: true }, orderBy: contactOrder },
        },
      }),
      this.prisma.vendor.count({ where }),
    ]);
    const ratings = await vendorRatings(
      this.prisma,
      rows.map((r) => r.id),
    );
    return toPage(
      rows.map(({ vendorContacts, ...v }) => ({
        ...v,
        contacts: vendorContacts.map(presentContact),
        rating: ratings.get(v.id) ?? null,
      })),
      total,
      q,
    );
  }

  private async visible(id: string, user: AuthUser) {
    return this.scope.requireVisible(
      user,
      'Vendor',
      (where) => this.prisma.vendor.findFirst({ where: where as Prisma.VendorWhereInput }),
      { id, deletedAt: null },
    );
  }

  async get(id: string, user: AuthUser) {
    await this.visible(id, user);
    const v = await this.prisma.vendor.findUniqueOrThrow({
      where: { id },
      include: {
        baseLocation: { select: { id: true, name: true, state: true } },
        onboardingBranch: { select: { id: true, code: true, name: true } },
        vendorContacts: { orderBy: contactOrder },
        ownerBrokerLinksAsBroker: {
          where: { isActive: true },
          include: { owner: { select: { id: true, firm: true, type: true, status: true } } },
        },
        ownerBrokerLinksAsOwner: {
          where: { isActive: true },
          include: { broker: { select: { id: true, firm: true, type: true, status: true } } },
        },
      },
    });
    const { vendorContacts, ownerBrokerLinksAsBroker, ownerBrokerLinksAsOwner, ...rest } = v;
    const brokers = ownerBrokerLinksAsOwner.map((l) => l.broker);
    const [blocked, ratings] = await Promise.all([
      this.blacklist.vendorsBlocked([id, ...brokers.map((b) => b.id)]),
      vendorRatings(this.prisma, [id]),
    ]);
    return {
      ...rest,
      rating: ratings.get(id) ?? null,
      contacts: vendorContacts.map(presentContact),
      owners: ownerBrokerLinksAsBroker.map((l) => l.owner),
      brokers: brokers.map((b) => ({ ...b, blacklisted: blocked.has(b.id) })),
      blacklisted: blocked.has(id),
      linkedBrokerBlacklisted: brokers.some((b) => blocked.has(b.id)),
    };
  }

  // ------------------------------------------------------------------ create / update
  private async assertRefs(dto: {
    baseLocationId?: string;
    onboardingBranchId?: string;
  }): Promise<void> {
    const errors: RawFieldError[] = [];
    if (dto.baseLocationId) {
      const l = await this.prisma.location.findUnique({
        where: { id: dto.baseLocationId },
        select: { isActive: true },
      });
      if (!l) errors.push({ field: 'baseLocationId', code: 'REF_NOT_FOUND' });
      else if (!l.isActive) errors.push({ field: 'baseLocationId', code: 'REF_INACTIVE' });
    }
    if (dto.onboardingBranchId) {
      const b = await this.prisma.branch.findUnique({
        where: { id: dto.onboardingBranchId },
        select: { isActive: true },
      });
      if (!b) errors.push({ field: 'onboardingBranchId', code: 'REF_NOT_FOUND' });
      else if (!b.isActive) errors.push({ field: 'onboardingBranchId', code: 'REF_INACTIVE' });
    }
    if (errors.length) throw this.invalid(...errors);
  }

  private async assertGstinFree(gstin: string, exceptId?: string): Promise<string> {
    const g = normalizeGstin(gstin);
    if (!g) throw this.invalid({ field: 'gstin', code: 'INVALID_GSTIN' });
    const dup = await this.prisma.vendor.findUnique({ where: { gstin: g }, select: { id: true } });
    if (dup && dup.id !== exceptId)
      throw new AppException(
        'DUPLICATE',
        { id: dup.id },
        { errors: [{ field: 'gstin', code: 'UNIQUE' }] },
      );
    return g;
  }

  /** Mobile numbers are unique platform-wide (a stricter reading of "unique per vendor type"). */
  private async assertMobilesFree(
    mobiles: { field: string; mobile: string }[],
    exceptContactId?: string,
  ): Promise<void> {
    const seen = new Set<string>();
    for (const m of mobiles) {
      if (seen.has(m.mobile)) throw this.invalid({ field: m.field, code: 'DUPLICATE_IN_FILE' });
      seen.add(m.mobile);
    }
    const rows = await this.prisma.vendorContact.findMany({
      where: { mobile: { in: [...seen] } },
      select: { id: true, mobile: true, vendorId: true, vendor: { select: { firm: true } } },
    });
    const errors: RawFieldError[] = [];
    let conflict: { id: string; vendorId: string } | undefined;
    for (const r of rows) {
      if (r.id === exceptContactId) continue;
      const m = mobiles.find((x) => x.mobile === r.mobile) as { field: string };
      errors.push({ field: m.field, code: 'MOBILE_TAKEN_BY', params: { firm: r.vendor.firm } });
      conflict ??= { id: r.id, vendorId: r.vendorId };
    }
    if (errors.length) throw new AppException('DUPLICATE', conflict, { errors });
  }

  private contactData(c: VendorContactInputDto, now: Date) {
    const mobile = normalizeMobile(c.mobile) as string;
    const whatsapp = c.whatsapp ? (normalizeMobile(c.whatsapp) ?? mobile) : mobile;
    return { name: c.name, mobile, whatsapp, waOptInAt: c.consent ? now : null };
  }

  async create(dto: CreateVendorDto, user: AuthUser) {
    await this.assertRefs(dto);
    const gstin = dto.gstin ? await this.assertGstinFree(dto.gstin) : undefined;

    const primaries = dto.contacts.filter((c) => c.isPrimary).length;
    if (primaries > 1) throw this.invalid({ field: 'contacts', code: 'ONE_PRIMARY' });
    const now = new Date();
    const contacts = dto.contacts.map((c, i) => ({
      ...this.contactData(c, now),
      isPrimary: primaries === 0 ? i === 0 : !!c.isPrimary,
    }));
    await this.assertMobilesFree(
      contacts.map((c, i) => ({ field: `contacts[${i}].mobile`, mobile: c.mobile })),
    );

    const onboardingBranchId =
      dto.onboardingBranchId ??
      (!user.scope.company && user.scope.branchIds.length === 1
        ? user.scope.branchIds[0]
        : undefined);
    if (onboardingBranchId && !user.scope.company)
      this.scope.assertBranch(user, onboardingBranchId);
    // a vendor without a branch is invisible to branch-scoped users, including its creator and the approver (G2)
    if (!onboardingBranchId && !user.scope.company)
      throw this.invalid({ field: 'onboardingBranchId', code: 'ONBOARDING_BRANCH_REQUIRED' });

    // Administrator-created vendors are approved at once (M05-10 #3, Assumed); everyone else needs approval.
    const autoApprove = user.roles.includes('ADMIN');
    const id = await this.prisma.$transaction(async (tx) => {
      const vendor = await tx.vendor.create({
        data: {
          type: dto.type,
          firm: dto.firm,
          gstin,
          pan: dto.pan,
          baseLocationId: dto.baseLocationId,
          onboardingBranchId,
          language: dto.language ?? 'HI',
          status: autoApprove ? 'ACTIVE' : 'PENDING_APPROVAL',
          approvedById: autoApprove ? (user.employeeId ?? null) : null,
          approvedAt: autoApprove ? now : null,
          createdBy: user.id,
        },
      });
      await this.audit.record(
        { action: 'CREATE', entity: 'Vendor', entityId: vendor.id, after: vendor },
        tx,
      );
      for (const c of contacts) {
        const row = await tx.vendorContact.create({
          data: {
            vendorId: vendor.id,
            name: c.name,
            mobile: c.mobile,
            whatsapp: c.whatsapp,
            isPrimary: c.isPrimary,
            waOptInAt: c.waOptInAt,
            createdBy: user.id,
          },
        });
        await this.audit.record(
          { action: 'CREATE', entity: 'VendorContact', entityId: row.id, after: row },
          tx,
        );
      }
      return vendor.id;
    });
    return this.get(id, user);
  }

  async update(id: string, dto: UpdateVendorDto, user: AuthUser) {
    const current = await this.visible(id, user);
    await this.assertRefs(dto);
    if (dto.onboardingBranchId && !user.scope.company)
      this.scope.assertBranch(user, dto.onboardingBranchId);
    const gstin = dto.gstin ? await this.assertGstinFree(dto.gstin, id) : undefined;
    if (dto.isActive === true && current.status === 'BLACKLISTED')
      throw new AppException('VENDOR_BLACKLISTED');
    await this.prisma.audited.vendor.update({
      where: { id },
      data: {
        firm: dto.firm,
        gstin,
        pan: dto.pan,
        baseLocationId: dto.baseLocationId,
        onboardingBranchId: dto.onboardingBranchId,
        language: dto.language,
        isActive: dto.isActive,
      },
    });
    return this.get(id, user);
  }

  // ------------------------------------------------------------------ lifecycle
  private async reasonText(dto: VendorActionDto): Promise<string | undefined> {
    let label: string | undefined;
    if (dto.reasonCodeId) {
      const r = await this.prisma.reasonCode.findUnique({
        where: { id: dto.reasonCodeId },
        select: { label: true },
      });
      if (!r) throw this.invalid({ field: 'reasonCodeId', code: 'REF_NOT_FOUND' });
      label = r.label;
    }
    return [label, dto.note].filter(Boolean).join(': ') || undefined;
  }

  /** Zonal Head / RM add vendors for approval (doc 03 "A"); a Branch Manager or administrator keeps the direct add. */
  static addNeedsOtherApprover(user: AuthUser): boolean {
    const r = user.roles;
    return (
      (r.includes('ZONAL_HEAD') || r.includes('RM')) &&
      !r.includes('ADMIN') &&
      !r.includes('BRANCH_MANAGER')
    );
  }

  async transition(id: string, action: VendorAction, dto: VendorActionDto, user: AuthUser) {
    const v = await this.visible(id, user);
    // whoever added the vendor never approves it (doc 03 "A" cell for Zonal Head and RM, "BM approves others' adds")
    if (
      action === 'approve' &&
      v.status === 'PENDING_APPROVAL' &&
      v.createdBy === user.id &&
      VendorsService.addNeedsOtherApprover(user)
    )
      throw new AppException('SELF_APPROVAL_FORBIDDEN');
    const reason = await this.reasonText(dto);
    if (REASON_REQUIRED.has(action) && (!reason || reason.length < 5))
      throw this.invalid({ field: 'note', code: 'REASON_REQUIRED' });
    if (v.status === 'BLACKLISTED')
      throw new AppException('INVALID_STATE_TRANSITION', {
        from: v.status,
        action,
        hint: 'REINSTATEMENT_ONLY',
      });
    const to = nextVendorStatus(v.status as VendorStatusName, action);
    if (!to) throw new AppException('INVALID_STATE_TRANSITION', { from: v.status, action });
    await this.prisma.$transaction(async (tx) => {
      const after = await tx.vendor.update({
        where: { id },
        data: {
          status: to,
          ...(action === 'approve'
            ? { approvedById: user.employeeId ?? null, approvedAt: new Date() }
            : {}),
        },
      });
      await this.audit.record(
        {
          action: action === 'approve' ? 'APPROVE' : action === 'reject' ? 'REJECT' : 'UPDATE',
          entity: 'Vendor',
          entityId: id,
          before: { status: v.status },
          after: { status: after.status },
          reason,
          branchId: v.onboardingBranchId,
        },
        tx,
      );
    });
    // the person who added the vendor hears the decision (US-M21-09 / M05-10); never blocks the decision itself
    if ((action === 'approve' || action === 'reject') && v.createdBy && v.createdBy !== user.id) {
      await this.notifications.notify(
        { userIds: [v.createdBy] },
        {
          type: 'approval.decided',
          titleKey: `notif.vendor.${action === 'approve' ? 'approved' : 'rejected'}.title`,
          bodyKey: 'notif.vendor.decided.body',
          params: { firm: v.firm, note: reason ?? '' },
          severity: action === 'approve' ? 'INFO' : 'WARN',
          entityType: 'Vendor',
          entityId: id,
          deepLink: `/vendors/${id}`,
          dedupeKey: `vendor:${id}:${action}`,
        },
      );
    }
    return this.get(id, user);
  }

  // ------------------------------------------------------------------ contacts
  async listContacts(vendorId: string, user: AuthUser) {
    await this.visible(vendorId, user);
    const rows = await this.prisma.vendorContact.findMany({
      where: { vendorId },
      orderBy: contactOrder,
    });
    return rows.map(presentContact);
  }

  private async demotePrimary(tx: Prisma.TransactionClient, vendorId: string): Promise<void> {
    const old = await tx.vendorContact.findMany({ where: { vendorId, isPrimary: true } });
    for (const o of old) {
      await tx.vendorContact.update({ where: { id: o.id }, data: { isPrimary: false } });
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'VendorContact',
          entityId: o.id,
          before: { isPrimary: true },
          after: { isPrimary: false },
        },
        tx,
      );
    }
  }

  async addContact(vendorId: string, dto: VendorContactInputDto, user: AuthUser) {
    await this.visible(vendorId, user);
    const c = this.contactData(dto, new Date());
    await this.assertMobilesFree([{ field: 'mobile', mobile: c.mobile }]);
    const hasPrimary = await this.prisma.vendorContact.count({
      where: { vendorId, isPrimary: true, isActive: true },
    });
    const id = await this.prisma.$transaction(async (tx) => {
      const makePrimary = !!dto.isPrimary || hasPrimary === 0;
      if (makePrimary) await this.demotePrimary(tx, vendorId);
      const row = await tx.vendorContact.create({
        data: {
          vendorId,
          name: c.name,
          mobile: c.mobile,
          whatsapp: c.whatsapp,
          isPrimary: makePrimary,
          waOptInAt: c.waOptInAt,
          createdBy: user.id,
        },
      });
      await this.audit.record(
        { action: 'CREATE', entity: 'VendorContact', entityId: row.id, after: row },
        tx,
      );
      return row.id;
    });
    return presentContact(await this.prisma.vendorContact.findUniqueOrThrow({ where: { id } }));
  }

  private async contactOf(vendorId: string, contactId: string, user: AuthUser) {
    await this.visible(vendorId, user);
    const c = await this.prisma.vendorContact.findFirst({ where: { id: contactId, vendorId } });
    if (!c) throw new AppException('NOT_FOUND');
    return c;
  }

  async updateContact(
    vendorId: string,
    contactId: string,
    dto: UpdateVendorContactDto,
    user: AuthUser,
  ) {
    const c = await this.contactOf(vendorId, contactId, user);
    if (dto.isPrimary === false && c.isPrimary)
      throw this.invalid({ field: 'isPrimary', code: 'ONE_PRIMARY' });
    const mobile = dto.mobile ? (normalizeMobile(dto.mobile) as string) : undefined;
    if (mobile && mobile !== c.mobile)
      await this.assertMobilesFree([{ field: 'mobile', mobile }], contactId);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      if (dto.isPrimary) await this.demotePrimary(tx, vendorId);
      const after = await tx.vendorContact.update({
        where: { id: contactId },
        data: {
          name: dto.name,
          mobile,
          whatsapp: dto.whatsapp ? (normalizeMobile(dto.whatsapp) ?? undefined) : undefined,
          isPrimary: dto.isPrimary,
          ...(dto.consent === true ? { waOptInAt: now } : {}),
          ...(dto.consent === false ? { waOptOutAt: now } : {}),
        },
      });
      await this.audit.record(
        { action: 'UPDATE', entity: 'VendorContact', entityId: contactId, before: c, after },
        tx,
      );
    });
    return presentContact(
      await this.prisma.vendorContact.findUniqueOrThrow({ where: { id: contactId } }),
    );
  }

  /** Soft removal (no hard delete of history); the last or primary active contact cannot be removed. */
  async removeContact(vendorId: string, contactId: string, user: AuthUser) {
    const c = await this.contactOf(vendorId, contactId, user);
    const active = await this.prisma.vendorContact.count({ where: { vendorId, isActive: true } });
    if (c.isActive && (active <= 1 || c.isPrimary))
      throw this.invalid({
        field: 'contactId',
        code: c.isPrimary ? 'ONE_PRIMARY' : 'AT_LEAST_ONE',
      });
    await this.prisma.audited.vendorContact.update({
      where: { id: contactId },
      data: { isActive: false },
    });
  }

  // ------------------------------------------------------------------ route mapping
  async listRoutes(vendorId: string, user: AuthUser) {
    await this.visible(vendorId, user);
    return {
      data: await this.prisma.vendorRoute.findMany({
        take: LIST_CAP,
        where: { vendorId, isActive: true },
        orderBy: { createdAt: 'asc' },
        include: {
          route: {
            select: {
              id: true,
              origin: { select: { id: true, name: true } },
              destination: { select: { id: true, name: true } },
            },
          },
          originRegion: { select: { id: true, name: true } },
          destRegion: { select: { id: true, name: true } },
        },
      }),
    };
  }

  /** Bulk replace: rows not in the request are deactivated (kept for history), new ones created, others updated. */
  async putRoutes(vendorId: string, dto: PutVendorRoutesDto, user: AuthUser) {
    await this.visible(vendorId, user);
    const errors: RawFieldError[] = [];
    const wanted = new Map<string, WantedRoute>();
    const pendingReturns: {
      f: string;
      route: { originId: string; destinationId: string; returnRouteId: string | null };
      base: WantedRoute;
    }[] = [];

    const routeIds = [...new Set(dto.routes.map((r) => r.routeId).filter((x): x is string => !!x))];
    const routes = await this.prisma.route.findMany({
      where: { id: { in: routeIds } },
      select: {
        id: true,
        isActive: true,
        originId: true,
        destinationId: true,
        returnRouteId: true,
      },
    });
    const routeById = new Map(routes.map((r) => [r.id, r]));
    const regionIds = [
      ...new Set(
        dto.routes
          .flatMap((r) => [r.originRegionId, r.destRegionId])
          .filter((x): x is string => !!x),
      ),
    ];
    const regions = new Set(
      (
        await this.prisma.region.findMany({
          where: { id: { in: regionIds } },
          select: { id: true },
        })
      ).map((r) => r.id),
    );
    const typeIds = [...new Set(dto.routes.flatMap((r) => r.vehicleTypeIds ?? []))];
    const types = new Set(
      (
        await this.prisma.vehicleType.findMany({
          where: { id: { in: typeIds }, isActive: true },
          select: { id: true },
        })
      ).map((t) => t.id),
    );
    const branchIds = [
      ...new Set(dto.routes.map((r) => r.approvedBranchId).filter((x): x is string => !!x)),
    ];
    const branches = new Set(
      (
        await this.prisma.branch.findMany({
          where: { id: { in: branchIds } },
          select: { id: true },
        })
      ).map((b) => b.id),
    );

    const add = (w: WantedRoute, field: string) => {
      const k = routeKey(w);
      if (wanted.has(k)) errors.push({ field, code: 'DUPLICATE_IN_FILE' });
      else wanted.set(k, w);
    };
    dto.routes.forEach((r, i) => {
      const f = `routes[${i}]`;
      if (!r.routeId && !r.originRegionId && !r.destRegionId) {
        errors.push({ field: f, code: 'ROUTE_REQUIRED' });
        return;
      }
      if (r.routeId && (r.originRegionId || r.destRegionId)) {
        errors.push({ field: `${f}.routeId`, code: 'INVALID_FORMAT' });
        return;
      }
      for (const [fld, id] of [
        ['originRegionId', r.originRegionId],
        ['destRegionId', r.destRegionId],
      ] as const)
        if (id && !regions.has(id)) errors.push({ field: `${f}.${fld}`, code: 'REF_NOT_FOUND' });
      (r.vehicleTypeIds ?? []).forEach((t, j) => {
        if (!types.has(t))
          errors.push({ field: `${f}.vehicleTypeIds[${j}]`, code: 'REF_NOT_FOUND' });
      });
      if (r.approvedBranchId && !branches.has(r.approvedBranchId))
        errors.push({ field: `${f}.approvedBranchId`, code: 'REF_NOT_FOUND' });
      const route = r.routeId ? routeById.get(r.routeId) : undefined;
      if (r.routeId && !route) errors.push({ field: `${f}.routeId`, code: 'REF_NOT_FOUND' });
      else if (route && !route.isActive)
        errors.push({ field: `${f}.routeId`, code: 'REF_INACTIVE' });
      const base: WantedRoute = {
        routeId: r.routeId ?? null,
        originRegionId: r.originRegionId ?? null,
        destRegionId: r.destRegionId ?? null,
        vehicleTypeIds: [...new Set(r.vehicleTypeIds ?? [])].sort(),
        approvedBranchId: r.approvedBranchId ?? null,
        isPreferred: !!r.isPreferred,
      };
      add(base, f);
      if (r.withReturn) {
        if (route) pendingReturns.push({ f, route, base });
        else
          add(
            { ...base, originRegionId: base.destRegionId, destRegionId: base.originRegionId },
            `${f}.withReturn`,
          );
      }
    });
    for (const p of pendingReturns) {
      const back =
        p.route.returnRouteId ??
        (
          await this.prisma.route.findUnique({
            where: {
              originId_destinationId: {
                originId: p.route.destinationId,
                destinationId: p.route.originId,
              },
            },
            select: { id: true },
          })
        )?.id;
      if (!back) errors.push({ field: `${p.f}.withReturn`, code: 'REF_NOT_FOUND' });
      else add({ ...p.base, routeId: back }, `${p.f}.withReturn`);
    }
    if (errors.length) throw this.invalid(...errors);

    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.vendorRoute.findMany({ where: { vendorId } });
      const byKey = new Map(existing.map((e) => [routeKey(e), e]));
      for (const [k, w] of wanted) {
        const e = byKey.get(k);
        if (e) {
          const same =
            e.isActive &&
            e.isPreferred === w.isPreferred &&
            e.approvedBranchId === w.approvedBranchId &&
            [...e.vehicleTypeIds].sort().join() === w.vehicleTypeIds.join();
          if (same) continue;
          const after = await tx.vendorRoute.update({
            where: { id: e.id },
            data: {
              vehicleTypeIds: w.vehicleTypeIds,
              approvedBranchId: w.approvedBranchId,
              isPreferred: w.isPreferred,
              isActive: true,
            },
          });
          await this.audit.record(
            { action: 'UPDATE', entity: 'VendorRoute', entityId: e.id, before: e, after },
            tx,
          );
        } else {
          const row = await tx.vendorRoute.create({ data: { vendorId, ...w, createdBy: user.id } });
          await this.audit.record(
            { action: 'CREATE', entity: 'VendorRoute', entityId: row.id, after: row },
            tx,
          );
        }
      }
      for (const e of existing) {
        if (e.isActive && !wanted.has(routeKey(e))) {
          await tx.vendorRoute.update({ where: { id: e.id }, data: { isActive: false } });
          await this.audit.record(
            {
              action: 'DEACTIVATE',
              entity: 'VendorRoute',
              entityId: e.id,
              before: e,
              after: { ...e, isActive: false },
            },
            tx,
          );
        }
      }
    });
    return this.listRoutes(vendorId, user);
  }

  // ------------------------------------------------------------------ owner-broker links
  async listOwners(vendorId: string, user: AuthUser) {
    await this.visible(vendorId, user);
    const [owners, brokers] = await Promise.all([
      this.prisma.ownerBrokerLink.findMany({
        where: { brokerId: vendorId, isActive: true },
        include: { owner: { select: { id: true, firm: true, type: true, status: true } } },
      }),
      this.prisma.ownerBrokerLink.findMany({
        where: { ownerId: vendorId, isActive: true },
        include: { broker: { select: { id: true, firm: true, type: true, status: true } } },
      }),
    ]);
    const blocked = await this.blacklist.vendorsBlocked(brokers.map((b) => b.brokerId));
    return {
      owners: owners.map((l) => ({ linkId: l.id, since: l.since, ...l.owner })),
      brokers: brokers.map((l) => ({
        linkId: l.id,
        since: l.since,
        ...l.broker,
        blacklisted: blocked.has(l.brokerId),
      })),
    };
  }

  /** Replace the owners linked to a broker. Owner or broker-cum-owner under a broker or broker-cum-owner only. */
  async putOwners(brokerId: string, dto: PutVendorOwnersDto, user: AuthUser) {
    const broker = await this.visible(brokerId, user);
    if (broker.type === 'OWNER')
      throw this.invalid({ field: 'vendorId', code: 'LINK_INVALID_TYPES' });
    const ownerIds = [...new Set(dto.ownerIds)];
    const owners = await this.prisma.vendor.findMany({
      where: { id: { in: ownerIds }, deletedAt: null },
      select: { id: true, type: true },
    });
    const byId = new Map(owners.map((o) => [o.id, o]));
    const errors: RawFieldError[] = [];
    ownerIds.forEach((id, i) => {
      const o = byId.get(id);
      if (!o) errors.push({ field: `ownerIds[${i}]`, code: 'REF_NOT_FOUND' });
      else if (id === brokerId)
        errors.push({ field: `ownerIds[${i}]`, code: 'SAME_VALUE', params: { other: 'vendorId' } });
      else if (o.type === 'BROKER')
        errors.push({ field: `ownerIds[${i}]`, code: 'LINK_INVALID_TYPES' });
    });
    if (errors.length) throw this.invalid(...errors);

    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.ownerBrokerLink.findMany({ where: { brokerId } });
      const byOwner = new Map(existing.map((e) => [e.ownerId, e]));
      for (const ownerId of ownerIds) {
        const e = byOwner.get(ownerId);
        if (e?.isActive) continue;
        if (e) {
          const after = await tx.ownerBrokerLink.update({
            where: { id: e.id },
            data: { isActive: true },
          });
          await this.audit.record(
            { action: 'UPDATE', entity: 'OwnerBrokerLink', entityId: e.id, before: e, after },
            tx,
          );
        } else {
          const row = await tx.ownerBrokerLink.create({
            data: { ownerId, brokerId, since: new Date(), createdBy: user.id },
          });
          await this.audit.record(
            { action: 'CREATE', entity: 'OwnerBrokerLink', entityId: row.id, after: row },
            tx,
          );
        }
      }
      for (const e of existing) {
        if (e.isActive && !ownerIds.includes(e.ownerId)) {
          await tx.ownerBrokerLink.update({ where: { id: e.id }, data: { isActive: false } });
          await this.audit.record(
            {
              action: 'DEACTIVATE',
              entity: 'OwnerBrokerLink',
              entityId: e.id,
              before: e,
              after: { ...e, isActive: false },
            },
            tx,
          );
        }
      }
    });
    return this.listOwners(brokerId, user);
  }
}
