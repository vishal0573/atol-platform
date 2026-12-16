import { Injectable } from '@nestjs/common';
import type { LoadType } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { canSeeVendorRate } from '../../common/field-mask/field-groups';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EnquiriesService } from '../enquiries/enquiries.service';
import { ExcelJS, safeCell, toBuffer } from '../imports/excel-io';
import { PlacementsService } from '../placements/placements.service';
import { Benchmark, quoteSummary, varianceAgainst } from '../rates/domain/benchmark';
import { RatesService, benchmarkKey } from '../rates/rates.service';
import { plain } from '../requirements/plain';
import { SettingsService } from '../config/settings.service';
import { LastPlacedRate, lastPlacedFigure } from './domain/last-placed';
import { compareRows, isLiveForSummary, totalPaise } from './domain/quote.rules';
import { lastPlacedKey, lastPlacedMany } from './last-placed.query';
import type { GridQueryDto } from './dto/quotes.dto';
import { LIST_CAP } from '../../common/dto/query-caps';

interface GridLine {
  lineId: string | null;
  lineNo: number | null;
  qty: number;
  routeId: string;
  vehicleTypeId: string;
  route: string;
  vehicleType: string;
  targetRatePaise: number | null;
  loadType: LoadType;
}

const rup = '[>=10000000]##\\,##\\,##\\,##0.00;[>=100000]##\\,##\\,##0.00;##,##0.00';

/** Quote reads for staff: comparison grid with benchmarks, revision timeline, single quote, export (M06, M09). */
@Injectable()
export class QuoteReadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rates: RatesService,
    private readonly placements: PlacementsService,
    private readonly enquiries: EnquiriesService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
  ) {}

  /** Quote by id when its requirement is inside the caller's data scope, else 404. */
  async loadVisibleQuote(id: string, user: AuthUser) {
    const q = await this.prisma.quote.findUnique({ where: { id } });
    if (!q) throw new AppException('NOT_FOUND');
    if (q.placementId) await this.placements.loadVisible(user, q.placementId);
    else if (q.enquiryId) await this.enquiries.loadVisible(user, q.enquiryId);
    return q;
  }

  async get(id: string, user: AuthUser) {
    const q = await this.loadVisibleQuote(id, user);
    const full = await this.prisma.quote.findUniqueOrThrow({
      where: { id: q.id },
      include: {
        vendor: { select: { id: true, firm: true, type: true, code: true } },
        enteredBy: { select: { id: true, employee: { select: { name: true } } } },
      },
    });
    const { benchmark, enteredBy, ...rest } = full;
    const vendorRate = canSeeVendorRate(user);
    const row = {
      ...rest,
      enteredBy: enteredBy ? { id: enteredBy.id, name: enteredBy.employee?.name ?? null } : null,
      onBehalfOf: full.isAssisted ? { vendorId: full.vendorId, firm: full.vendor.firm } : null,
      ...(vendorRate
        ? {
            totalPaise: totalPaise(
              Number(full.ratePaise),
              full.rate2Paise === null ? null : Number(full.rate2Paise),
            ),
            benchmarkAtWrite: benchmark,
          }
        : { rate2Paise: undefined }),
    };
    return plain(row);
  }

  /** Revision timeline with old and new values per change (M06 US-08.4); every revision is kept. */
  async revisions(id: string, user: AuthUser) {
    const q = await this.loadVisibleQuote(id, user);
    const rows = await this.prisma.quoteRevision.findMany({
      where: { quoteId: id },
      orderBy: { revisionNo: 'asc' },
      include: {
        changedBy: { select: { id: true, type: true, employee: { select: { name: true } } } },
      },
    });
    const vendorRate = canSeeVendorRate(user);
    const val = (r: (typeof rows)[number]) => ({
      ratePaise: Number(r.ratePaise),
      rate2Paise: r.rate2Paise === null ? null : Number(r.rate2Paise),
      qtyAvailable: r.qtyAvailable,
      availability: r.availability as string,
      availableAt: r.availableAt ? r.availableAt.toISOString() : null,
      remarks: r.remarks,
    });
    const data = rows.map((r, i) => {
      const now = val(r);
      const before = i > 0 ? val(rows[i - 1] as (typeof rows)[number]) : null;
      const changes = before
        ? (Object.keys(now) as (keyof typeof now)[])
            .filter((f) => before[f] !== now[f])
            .filter((f) => vendorRate || (f !== 'ratePaise' && f !== 'rate2Paise'))
            .map((f) => ({ field: f, from: before[f], to: now[f] }))
        : [];
      return {
        revisionNo: r.revisionNo,
        at: r.createdAt,
        source: r.source,
        reason: r.reason,
        changedBy: r.changedBy
          ? { id: r.changedBy.id, type: r.changedBy.type, name: r.changedBy.employee?.name ?? null }
          : null,
        values: vendorRate ? now : { ...now, ratePaise: undefined, rate2Paise: undefined },
        changes,
      };
    });
    return plain({ quoteId: q.id, current: q.revisionNo, data });
  }

  // ------------------------------------------------------------------ comparison grid

  private async requirement(kind: 'enquiry' | 'placement', id: string, user: AuthUser) {
    if (kind === 'placement') {
      const p = await this.placements.loadVisible(user, id);
      const lines: GridLine[] = [
        {
          lineId: null,
          lineNo: null,
          qty: p.qtyRequired,
          routeId: p.routeId,
          vehicleTypeId: p.vehicleTypeId,
          route: `${p.route.origin.name} - ${p.route.destination.name}`,
          vehicleType: p.vehicleType.name,
          targetRatePaise: p.clientRatePaise === null ? null : Number(p.clientRatePaise),
          loadType: p.loadType,
        },
      ];
      return {
        head: {
          kind,
          id: p.id,
          number: p.number,
          status: p.status,
          branchId: p.branchId,
          quoteDeadlineAt: p.quoteDeadlineAt,
          deadlineAt: p.deadlineAt,
          qtyRequired: p.qtyRequired,
          clientRatePaise: p.clientRatePaise === null ? null : Number(p.clientRatePaise),
        },
        deadline: p.quoteDeadlineAt ?? p.deadlineAt ?? null,
        lines,
      };
    }
    const e = await this.enquiries.loadVisible(user, id);
    const lines: GridLine[] = e.enquiryLines.map((l) => ({
      lineId: l.id,
      lineNo: l.lineNo,
      qty: l.qty,
      routeId: l.routeId,
      vehicleTypeId: l.vehicleTypeId,
      route: `${l.route.origin.name} - ${l.route.destination.name}`,
      vehicleType: l.vehicleType.name,
      targetRatePaise: l.targetRatePaise === null ? null : Number(l.targetRatePaise),
      loadType: l.loadType,
    }));
    return {
      head: {
        kind,
        id: e.id,
        number: e.number,
        status: e.status,
        branchId: e.branchId,
        quoteDeadlineAt: e.quoteDeadlineAt,
        qtyRequired: lines.reduce((s, l) => s + l.qty, 0),
        clientRatePaise: e.clientRatePaise === null ? null : Number(e.clientRatePaise),
      },
      deadline: e.quoteDeadlineAt ?? null,
      lines,
    };
  }

  /**
   * Comparison grid for one enquiry or placement: live quotes sorted by total rate with the benchmark (live) and the
   * write-time snapshot, variance, summary (lowest, average, median) and vendors not heard from. Confidential parts
   * follow the caller: vendor rates and benchmarks need `placements.allocate`/`rates.view`; client rate and margin
   * need their field groups (stripped by the global mask).
   */
  async grid(kind: 'enquiry' | 'placement', id: string, q: GridQueryDto, user: AuthUser) {
    const req = await this.requirement(kind, id, user);
    const vendorRate = canSeeVendorRate(user);
    const where = kind === 'enquiry' ? { enquiryId: id } : { placementId: id };
    // Access was checked above (`requirement`); nothing below runs for a caller who may not see this requirement.
    // The reads are independent, so they run together: quotes, recipients and the benchmarks of the requirement's
    // own lines, then the approved-route lookup and the benchmarks of any quote-specific vehicle type.
    const vendorSel = { id: true, firm: true, type: true, code: true, appStatus: true } as const;
    const lineKeys = req.lines.map((l) => ({ routeId: l.routeId, vehicleTypeId: l.vehicleTypeId }));
    const [quotes, recipients, lineBenchmarks] = await Promise.all([
      this.prisma.quote.findMany({
        take: LIST_CAP,
        where: {
          ...where,
          ...(q.includeInactive ? {} : { status: { notIn: ['WITHDRAWN', 'DECLINED'] as never[] } }),
        },
        include: {
          vendor: { select: vendorSel },
          enteredBy: { select: { id: true, employee: { select: { name: true } } } },
        },
      }),
      this.prisma.requirementRecipient.findMany({
        take: LIST_CAP,
        where: { ...where, kind: 'VENDOR', deliveryStatus: { not: 'SUPPRESSED' } },
        include: { vendor: { select: vendorSel } },
      }),
      vendorRate
        ? this.rates.benchmarkMany(lineKeys)
        : Promise.resolve(new Map<string, Benchmark>()),
    ]);
    const vendorIds = [
      ...new Set([
        ...quotes.map((x) => x.vendorId),
        ...recipients.map((r) => r.vendorId as string),
      ]),
    ];
    const lineOf = (qt: (typeof quotes)[number]) =>
      req.lines.find((l) => l.lineId === qt.enquiryLineId) ?? (req.lines[0] as GridLine);
    const pairs = quotes.map((x) => ({
      routeId: lineOf(x).routeId,
      vehicleTypeId: x.vehicleTypeId ?? lineOf(x).vehicleTypeId,
    }));
    const [approvedRoutes, extraBenchmarks] = await Promise.all([
      this.prisma.vendorRoute.findMany({
        where: {
          vendorId: { in: vendorIds },
          routeId: { in: req.lines.map((l) => l.routeId) },
          isActive: true,
          isPreferred: true,
        },
        select: { vendorId: true, routeId: true },
      }),
      vendorRate
        ? this.rates.benchmarkMany(
            pairs.filter((p) => !lineBenchmarks.has(benchmarkKey(p.routeId, p.vehicleTypeId))),
          )
        : Promise.resolve(new Map<string, Benchmark>()),
    ]);
    const benchmarks = new Map<string, Benchmark>([...lineBenchmarks, ...extraBenchmarks]);
    // Last placed rate per route + vehicle type + load type (cost control): confidential like the benchmark it sits beside
    const lastKeyOf = (l: GridLine, vehicleTypeId: string) => ({
      routeId: l.routeId,
      vehicleTypeId,
      loadType: l.loadType,
    });
    const [lastPlaced, lastCheckOn, lastCheckPct] = vendorRate
      ? await Promise.all([
          lastPlacedMany(this.prisma, [
            ...req.lines.map((l) => lastKeyOf(l, l.vehicleTypeId)),
            ...quotes.map((x) => lastKeyOf(lineOf(x), x.vehicleTypeId ?? lineOf(x).vehicleTypeId)),
          ]),
          this.settings.get('quote.lastPlacedCheck', { branchId: req.head.branchId }),
          this.settings.get('quote.aboveLastPlacedPct', { branchId: req.head.branchId }),
        ])
      : [new Map<string, LastPlacedRate>(), false, 0];
    const approved = new Set(approvedRoutes.map((r) => r.vendorId));
    const contact = new Map(recipients.map((r) => [r.vendorId, r.contactStatus]));

    const rows = quotes.map((x) => {
      const line = lineOf(x);
      const total = totalPaise(
        Number(x.ratePaise),
        x.rate2Paise === null ? null : Number(x.rate2Paise),
      );
      const bm =
        benchmarks.get(benchmarkKey(line.routeId, x.vehicleTypeId ?? line.vehicleTypeId)) ?? null;
      const isLate = x.isLate && !!req.deadline && x.receivedAt > req.deadline;
      return {
        id: x.id,
        enquiryLineId: x.enquiryLineId,
        lineNo: line.lineNo,
        vendor: x.vendor,
        approved: approved.has(x.vendorId),
        contactStatus: contact.get(x.vendorId) ?? null,
        status: x.status,
        source: x.source,
        isAssisted: x.isAssisted,
        enteredBy: x.enteredBy
          ? { id: x.enteredBy.id, name: x.enteredBy.employee?.name ?? null }
          : null,
        onBehalfOf: x.isAssisted ? { vendorId: x.vendorId, firm: x.vendor.firm } : null,
        qtyAvailable: x.qtyAvailable,
        availability: x.availability,
        availableAt: x.availableAt,
        validTill: x.validTill,
        remarks: x.remarks,
        isLate,
        revisionNo: x.revisionNo,
        revised: x.revisionNo > 1,
        anomalyFlag: x.anomalyFlag,
        locked: !!x.lockedAt || x.status === 'SELECTED',
        receivedAt: x.receivedAt,
        // confidential: vendor (buy) rate columns and the benchmark that is derived from them
        ...(vendorRate
          ? {
              ratePaise: Number(x.ratePaise),
              rate2Paise: x.rate2Paise === null ? null : Number(x.rate2Paise),
              totalPaise: total,
              benchmarkAtWrite: x.benchmark,
              variance: x.status === 'DECLINED' ? null : varianceAgainst(total, bm),
              lastPlaced:
                x.status === 'DECLINED'
                  ? null
                  : lastPlacedFigure(
                      total,
                      lastPlaced.get(
                        lastPlacedKey(lastKeyOf(line, x.vehicleTypeId ?? line.vehicleTypeId)),
                      ) ?? null,
                      lastCheckOn,
                      lastCheckPct,
                    ),
            }
          : {}),
        // client_rate / margin groups: removed by the field mask unless the caller holds them
        ...(vendorRate && line.targetRatePaise !== null && x.status !== 'DECLINED'
          ? { marginPaise: line.targetRatePaise - total }
          : {}),
        _total: total,
      };
    });
    rows.sort((a, b) =>
      compareRows(
        { status: a.status, isLate: a.isLate, totalPaise: a._total, receivedAt: a.receivedAt },
        { status: b.status, isLate: b.isLate, totalPaise: b._total, receivedAt: b.receivedAt },
      ),
    );

    const lines = req.lines.map((l) => {
      const live = rows.filter((r) => r.lineNo === l.lineNo && isLiveForSummary(r.status));
      const s = quoteSummary(live.map((r) => r._total));
      const bm = benchmarks.get(benchmarkKey(l.routeId, l.vehicleTypeId)) ?? null;
      return {
        lineId: l.lineId,
        lineNo: l.lineNo,
        qty: l.qty,
        route: l.route,
        vehicleType: l.vehicleType,
        targetRatePaise: l.targetRatePaise,
        quoteCount: s.count,
        singleQuote: s.count === 1,
        ...(vendorRate
          ? {
              summary: {
                lowestPaise: s.lowestPaise,
                averagePaise: s.averagePaise,
                medianPaise: s.medianPaise,
              },
              benchmark: bm,
              lastPlaced: lastPlacedFigure(
                null,
                lastPlaced.get(lastPlacedKey(lastKeyOf(l, l.vehicleTypeId))) ?? null,
                lastCheckOn,
                lastCheckPct,
              ),
            }
          : {}),
      };
    });
    const heard = new Set(quotes.map((x) => x.vendorId));
    const noQuote = recipients
      .filter((r) => r.vendorId && !heard.has(r.vendorId))
      .map((r) => ({
        vendor: r.vendor,
        approved: approved.has(r.vendorId as string),
        contactStatus: r.contactStatus,
        deliveryStatus: r.deliveryStatus,
      }));
    return plain({
      requirement: req.head,
      canSeeRates: vendorRate,
      lines,
      rows: rows.filter((r) => !q.lateOnly || r.isLate).map(({ _total, ...r }) => r),
      noQuote,
    });
  }

  /** Comparison export (.xlsx): same masking as the grid, cells made formula-safe, audited as EXPORT. */
  async exportGrid(kind: 'enquiry' | 'placement', id: string, user: AuthUser): Promise<Buffer> {
    const g = (await this.grid(kind, id, { includeInactive: true }, user)) as unknown as {
      requirement: { number: string };
      canSeeRates: boolean;
      rows: Record<string, any>[];
    };
    const showMargin = user.fieldGroups.has('margin');
    const cols: { header: string; key: string; width: number; money?: boolean }[] = [
      { header: 'Line', key: 'lineNo', width: 6 },
      { header: 'Vendor', key: 'vendor', width: 28 },
      { header: 'Approved', key: 'approved', width: 10 },
      { header: 'Status', key: 'status', width: 14 },
      { header: 'Late', key: 'late', width: 6 },
      ...(g.canSeeRates
        ? [
            { header: 'Rate (INR)', key: 'rate', width: 14, money: true },
            { header: 'Second part (INR)', key: 'rate2', width: 16, money: true },
            { header: 'Total (INR)', key: 'total', width: 14, money: true },
            { header: 'Variance vs last %', key: 'varLast', width: 16 },
            { header: 'Variance vs 3-month avg %', key: 'var3', width: 22 },
            { header: 'Band', key: 'band', width: 8 },
          ]
        : []),
      { header: 'Qty offered', key: 'qty', width: 10 },
      { header: 'Availability', key: 'availability', width: 14 },
      { header: 'Source', key: 'source', width: 12 },
      { header: 'Entered by', key: 'enteredBy', width: 20 },
      { header: 'Revision', key: 'revisionNo', width: 9 },
      { header: 'Received at', key: 'receivedAt', width: 20 },
      ...(showMargin ? [{ header: 'Margin (INR)', key: 'margin', width: 14, money: true }] : []),
      { header: 'Remarks', key: 'remarks', width: 30 },
    ];
    const wb = new ExcelJS.Workbook();
    wb.creator = 'ATOL';
    const ws = wb.addWorksheet('Quotes');
    ws.columns = cols.map((c) => ({ header: c.header, key: c.key, width: c.width }));
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: 'frozen', ySplit: 1 }];
    const rupees = (p: unknown) => (typeof p === 'number' ? p / 100 : null);
    for (const r of g.rows) {
      ws.addRow({
        lineNo: r['lineNo'] ?? '',
        vendor: safeCell(r['vendor']?.firm ?? ''),
        approved: r['approved'] ? 'Yes' : 'No',
        status: r['status'],
        late: r['isLate'] ? 'Late' : '',
        rate: rupees(r['ratePaise']),
        rate2: rupees(r['rate2Paise']),
        total: rupees(r['totalPaise']),
        varLast: r['variance']?.last ?? null,
        var3: r['variance']?.m3 ?? null,
        band: r['variance']?.band ?? '',
        qty: r['qtyAvailable'],
        availability: r['availability'],
        source: r['source'],
        enteredBy: safeCell(r['enteredBy']?.name ?? ''),
        revisionNo: r['revisionNo'],
        receivedAt: r['receivedAt'] ? new Date(r['receivedAt']) : null,
        margin: showMargin ? rupees(r['marginPaise']) : null,
        remarks: safeCell(r['remarks'] ?? ''),
      });
    }
    cols.forEach((c, i) => {
      if (c.money) ws.getColumn(i + 1).numFmt = rup;
      if (c.key === 'receivedAt') ws.getColumn(i + 1).numFmt = 'dd-mmm-yyyy hh:mm';
    });
    await this.audit.record({
      action: 'EXPORT',
      entity: 'QuoteGrid',
      entityId: id,
      after: { kind, number: g.requirement.number, rows: g.rows.length, rates: g.canSeeRates },
    });
    return toBuffer(wb);
  }
}
