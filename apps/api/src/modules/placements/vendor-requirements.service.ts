import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { I18nService } from 'nestjs-i18n';
import type { AuthUser } from '../../common/auth-user';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { plain } from '../requirements/plain';
import type { VendorRequirementListQueryDto } from './dto/placements.dto';

const DEVANAGARI = /[ऀ-ॿ]/;

type Lang = 'en' | 'hi';

const locationInclude = { select: { name: true, aliases: true } } as const;
const routeSelect = {
  select: { id: true, origin: locationInclude, destination: locationInclude },
} as const;

/** Enquiries a vendor may ever see: immediate SINGLE/MULTIPLE, already posted. RFQ and CONTRACT never (R-07). */
const ENQUIRY_VISIBLE: Prisma.EnquiryWhereInput = {
  deletedAt: null,
  type: { in: ['SINGLE', 'MULTIPLE'] },
  duration: 'IMMEDIATE',
  status: { notIn: ['DRAFT', 'SCHEDULED'] },
};
const PLACEMENT_VISIBLE: Prisma.PlacementWhereInput = {
  deletedAt: null,
  status: { not: 'DRAFT' },
};

/**
 * Partner (vendor) read model (ATOL-319, M04): only requirements sent to the calling vendor, in Hindi or English,
 * never the client, client rate, internal remarks, other vendors or their rates, and never RFQ/contract enquiries.
 * Built as explicit whitelists, so a new column is invisible to vendors until it is added here.
 */
@Injectable()
export class VendorRequirementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly i18n: I18nService,
  ) {}

  private t(key: string, lang: Lang): string {
    return this.i18n.translate(`requirements.${key}`, { lang }) as string;
  }

  private place(loc: { name: string; aliases: string[] }, lang: Lang): string {
    if (lang !== 'hi') return loc.name;
    return loc.aliases.find((a) => DEVANAGARI.test(a)) ?? loc.name;
  }

  private route(
    r: {
      id: string;
      origin: { name: string; aliases: string[] };
      destination: { name: string; aliases: string[] };
    },
    lang: Lang,
  ) {
    return {
      id: r.id,
      origin: this.place(r.origin, lang),
      destination: this.place(r.destination, lang),
    };
  }

  private vendorId(user: AuthUser): string {
    if (!user.vendorId) throw new AppException('FORBIDDEN');
    return user.vendorId;
  }

  async list(q: VendorRequirementListQueryDto, user: AuthUser): Promise<Page<unknown>> {
    const vendorId = this.vendorId(user);
    const lang = user.language;
    const openOnly = q.open
      ? {
          OR: [
            { enquiry: { status: { in: ['POSTED', 'QUOTING', 'PAUSED'] as never[] } } },
            {
              placement: {
                status: {
                  in: [
                    'POSTED',
                    'QUOTES_RECEIVED',
                    'VENDOR_SELECTED',
                    'PARTIALLY_PLACED',
                  ] as never[],
                },
              },
            },
          ],
        }
      : {};
    const where: Prisma.RequirementRecipientWhereInput = {
      vendorId,
      kind: 'VENDOR',
      deliveryStatus: { not: 'SUPPRESSED' },
      AND: [
        {
          OR: [
            ...(q.kind === 'PLACEMENT' ? [] : [{ enquiry: ENQUIRY_VISIBLE }]),
            ...(q.kind === 'ENQUIRY' ? [] : [{ placement: PLACEMENT_VISIBLE }]),
          ],
        },
        openOnly,
      ],
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.requirementRecipient.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...toSkipTake(q),
        select: {
          id: true,
          channel: true,
          contactStatus: true,
          createdAt: true,
          openedAt: true,
          enquiry: {
            select: {
              id: true,
              number: true,
              status: true,
              priority: true,
              quoteDeadlineAt: true,
              enquiryLines: {
                orderBy: { lineNo: 'asc' },
                select: {
                  lineNo: true,
                  qty: true,
                  loadingAt: true,
                  route: routeSelect,
                  vehicleType: { select: { name: true } },
                },
              },
            },
          },
          placement: {
            select: {
              id: true,
              number: true,
              status: true,
              priority: true,
              qtyRequired: true,
              loadingAt: true,
              quoteDeadlineAt: true,
              deadlineAt: true,
              route: routeSelect,
              vehicleType: { select: { name: true } },
            },
          },
        },
      }),
      this.prisma.requirementRecipient.count({ where }),
    ]);
    const data = rows.map((r) => {
      if (r.enquiry) {
        const e = r.enquiry;
        return {
          kind: 'ENQUIRY',
          id: e.id,
          number: e.number,
          status: e.status,
          statusLabel: this.t(`status.enquiry.${e.status}`, lang),
          priority: e.priority,
          totalQty: e.enquiryLines.reduce((s, l) => s + l.qty, 0),
          quoteDeadlineAt: e.quoteDeadlineAt,
          lines: e.enquiryLines.map((l) => ({
            lineNo: l.lineNo,
            qty: l.qty,
            loadingAt: l.loadingAt,
            vehicleType: l.vehicleType.name,
            route: this.route(l.route, lang),
          })),
          receivedAt: r.createdAt,
          opened: !!r.openedAt,
        };
      }
      const p = r.placement as NonNullable<typeof r.placement>;
      return {
        kind: 'PLACEMENT',
        id: p.id,
        number: p.number,
        status: p.status,
        statusLabel: this.t(`status.placement.${p.status}`, lang),
        priority: p.priority,
        totalQty: p.qtyRequired,
        loadingAt: p.loadingAt,
        quoteDeadlineAt: p.quoteDeadlineAt,
        deadlineAt: p.deadlineAt,
        vehicleType: p.vehicleType.name,
        route: this.route(p.route, lang),
        receivedAt: r.createdAt,
        opened: !!r.openedAt,
      };
    });
    return toPage(plain(data), total, q);
  }

  /** Detail of one requirement sent to this vendor; opening it records "seen". Others are a 404 (never a hint). */
  async detail(kind: 'enquiry' | 'placement', id: string, user: AuthUser) {
    const vendorId = this.vendorId(user);
    const lang = user.language;
    const recipient = await this.prisma.requirementRecipient.findFirst({
      where: {
        vendorId,
        kind: 'VENDOR',
        deliveryStatus: { not: 'SUPPRESSED' },
        ...(kind === 'enquiry'
          ? { enquiryId: id, enquiry: ENQUIRY_VISIBLE }
          : { placementId: id, placement: PLACEMENT_VISIBLE }),
      },
    });
    if (!recipient) throw new AppException('NOT_FOUND');
    if (!recipient.openedAt) {
      await this.prisma.requirementRecipient.update({
        where: { id: recipient.id },
        data: {
          openedAt: new Date(),
          ...(['SENT'].includes(recipient.contactStatus) ? { contactStatus: 'SEEN' as const } : {}),
        },
      });
    }

    if (kind === 'enquiry') {
      const e = await this.prisma.enquiry.findUniqueOrThrow({
        where: { id },
        select: {
          id: true,
          number: true,
          status: true,
          priority: true,
          quoteDeadlineAt: true,
          remarks: true,
          version: true,
          enquiryLines: {
            orderBy: { lineNo: 'asc' },
            select: {
              id: true,
              lineNo: true,
              qty: true,
              material: true,
              weightT: true,
              loadingAt: true,
              specialNeeds: true,
              route: routeSelect,
              vehicleType: { select: { name: true } },
            },
          },
        },
      });
      return plain({
        kind: 'ENQUIRY',
        id: e.id,
        number: e.number,
        version: e.version,
        status: e.status,
        statusLabel: this.t(`status.enquiry.${e.status}`, lang),
        priority: e.priority,
        priorityLabel: this.t(`priority.${e.priority}`, lang),
        quoteDeadlineAt: e.quoteDeadlineAt,
        remarks: e.remarks,
        lines: e.enquiryLines.map((l) => ({
          id: l.id,
          lineNo: l.lineNo,
          qty: l.qty,
          material: l.material,
          weightT: l.weightT,
          loadingAt: l.loadingAt,
          specialNeeds: l.specialNeeds,
          vehicleType: l.vehicleType.name,
          route: this.route(l.route, lang),
        })),
      });
    }

    const p = await this.prisma.placement.findUniqueOrThrow({
      where: { id },
      select: {
        id: true,
        number: true,
        status: true,
        priority: true,
        version: true,
        qtyRequired: true,
        loadingAt: true,
        loadingPoint: true,
        unloadingPoint: true,
        quoteDeadlineAt: true,
        deadlineAt: true,
        remarks: true,
        route: routeSelect,
        vehicleType: { select: { name: true } },
        placementAllocations: {
          where: { vendorId },
          orderBy: { lineNo: 'asc' },
          select: {
            lineNo: true,
            status: true,
            source: true,
            vehicleRegNo: true,
            driverName: true,
            driverMobile: true,
            ratePaise: true,
            reportingAt: true,
          },
        },
      },
    });
    return plain({
      kind: 'PLACEMENT',
      id: p.id,
      number: p.number,
      version: p.version,
      status: p.status,
      statusLabel: this.t(`status.placement.${p.status}`, lang),
      priority: p.priority,
      priorityLabel: this.t(`priority.${p.priority}`, lang),
      qtyRequired: p.qtyRequired,
      loadingAt: p.loadingAt,
      loadingPoint: p.loadingPoint,
      unloadingPoint: p.unloadingPoint,
      quoteDeadlineAt: p.quoteDeadlineAt,
      deadlineAt: p.deadlineAt,
      remarks: p.remarks,
      vehicleType: p.vehicleType.name,
      route: this.route(p.route, lang),
      // only this vendor's own lines, with the rate this vendor agreed
      myAllocations: p.placementAllocations.map((a) => ({
        ...a,
        statusLabel: this.t(`status.allocation.${a.status}`, lang),
        sourceLabel: this.t(`source.${a.source}`, lang),
        detailsReceived: !!a.vehicleRegNo && !!a.driverMobile,
      })),
    });
  }
}
