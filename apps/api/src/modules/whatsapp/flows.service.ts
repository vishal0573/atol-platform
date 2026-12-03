import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { I18nService } from 'nestjs-i18n';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SettingsService } from '../config/settings.service';
import { WhatsAppConfig } from './core/whatsapp.config';
import { QUOTE_CHANNEL_SUBMITTER, QuoteChannelSubmitter } from './quote-submitter.port';

/** Decrypted Flow data-exchange request (Meta Flows endpoint spec). */
export interface FlowRequest {
  version?: string;
  action: 'INIT' | 'data_exchange' | 'BACK' | 'ping' | string;
  screen?: string;
  flow_token?: string;
  data?: Record<string, unknown>;
}
export interface FlowResponse {
  screen?: string;
  data: Record<string, unknown>;
}

type Lang = 'en' | 'hi';
const MIN_RATE_RUPEES = 1000; // doc M17 US-M17-01: sanity range 1,000 to 10,00,000 (Assumed; upper bound is quote.maxRatePaise)
const AVAILABILITY = ['NOW', 'FROM_DATE', 'NOT_AVAILABLE'] as const;
type Availability = (typeof AVAILABILITY)[number];

/**
 * One-tap quote Flow (ATOL-423). Screens (names the Flow JSON in Meta must use):
 *   QUOTE_FORM  - INIT / BACK; data_exchange from it validates and returns CONFIRM
 *   CONFIRM     - data_exchange from it submits the quote and returns SUCCESS
 *   SUCCESS     - terminal, returns `extension_message_response` so WhatsApp sends the nfm_reply
 *   CLOSED      - terminal "requirement closed" (also the neutral screen for blocked vendors)
 * The `flow_token` is the raw QuoteToken value (purpose WA_FLOW); it binds the vendor and the requirement, so a forwarded
 * button used from another number only ever acts for the vendor the token was issued to.
 */
@Injectable()
export class FlowsService {
  private readonly logger = new Logger(FlowsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly i18n: I18nService,
    private readonly cfg: WhatsAppConfig,
    @Optional() @Inject(QUOTE_CHANNEL_SUBMITTER) private readonly quotes?: QuoteChannelSubmitter,
  ) {}

  private t(key: string, lang: Lang, args?: Record<string, unknown>): string {
    return this.i18n.t(`wa.${key}`, { lang, args }) as string;
  }

  async handle(req: FlowRequest): Promise<FlowResponse> {
    if (req.action === 'ping') return { data: { status: 'active' } };
    // Meta reports errors in the Flow itself as { data: { error, error_message } }: acknowledge, nothing else to do
    if (req.data && typeof req.data['error'] === 'string') {
      this.logger.warn(`Flow reported an error: ${String(req.data['error'])}`);
      return { data: { acknowledged: true } };
    }
    const ctx = await this.resolveToken(req.flow_token);
    if (!ctx) return this.closed('hi', 'closed');
    const lang = ctx.lang;
    const open = ctx.open;
    if (!open) return this.closed(lang, 'closed');

    if (req.action === 'INIT' || req.action === 'BACK' || !req.screen) return this.form(ctx);
    if (req.action !== 'data_exchange') return this.form(ctx);

    const input = this.parseInput(req.data ?? {}, ctx);
    if ('errorMessage' in input)
      return this.form(ctx, { error_message: input.errorMessage, ...this.echo(req.data) });
    if (req.screen === 'QUOTE_FORM') {
      return {
        screen: 'CONFIRM',
        data: {
          ...this.summary(ctx),
          rate: input.rupees,
          rate_text: `₹${input.rupees.toLocaleString('en-IN')}`,
          qty_available: input.qty,
          availability: input.availability,
          availability_text: this.t(`flow.availability.${input.availability}`, lang),
          remarks: input.remarks ?? '',
          title: this.t('flow.confirm_title', lang),
          submit_label: this.t('flow.submit', lang),
        },
      };
    }
    return this.submit(ctx, input, req);
  }

  // ------------------------------------------------------------------ steps

  private async submit(
    ctx: NonNullable<Awaited<ReturnType<FlowsService['resolveToken']>>>,
    input: { rupees: number; qty: number; availability: Availability; remarks?: string },
    req: FlowRequest,
  ): Promise<FlowResponse> {
    const lang = ctx.lang;
    if (!this.quotes) {
      this.logger.error('Flow submit: the quotes service is not wired');
      return this.form(ctx, { error_message: this.t('flow.try_again', lang) });
    }
    try {
      const out = await this.quotes.submitFromChannel({
        vendorId: ctx.vendorId,
        source: 'WHATSAPP_FLOW',
        ...(ctx.kind === 'placement'
          ? { placementId: ctx.requirementId }
          : { enquiryId: ctx.requirementId }),
        ratePaise: input.rupees * 100,
        qtyAvailable: input.qty,
        availability: input.availability,
        remarks: input.remarks,
        // same token + same values = same quote (Meta may repeat a data_exchange); a changed rate is a revision
        clientRequestId: `wf:${createHash('sha256')
          .update(
            `${req.flow_token}|${input.rupees}|${input.qty}|${input.availability}|${input.remarks ?? ''}`,
          )
          .digest('hex')
          .slice(0, 40)}`,
      });
      return {
        screen: 'SUCCESS',
        data: {
          extension_message_response: {
            params: {
              flow_token: req.flow_token,
              quote_id: String(out.quote.id ?? ''),
              revised: out.revised,
            },
          },
        },
      };
    } catch (e) {
      if (!(e instanceof AppException)) {
        this.logger.error(`Flow submit failed: ${(e as Error).message}`);
        return this.form(ctx, { error_message: this.t('flow.try_again', lang) });
      }
      switch (e.code) {
        case 'QUOTE_DEADLINE_PASSED':
        case 'REQUIREMENT_CLOSED':
        case 'NOT_FOUND':
          return this.closed(lang, 'closed');
        case 'VENDOR_BLACKLISTED':
        case 'FORBIDDEN':
          this.logger.warn(`Flow quote blocked for vendor ${ctx.vendorId}: ${e.code}`); // neutral text to the vendor (M17 US-M17-01 #4)
          return this.closed(lang, 'blocked');
        case 'VALIDATION_FAILED':
          return this.form(ctx, { error_message: this.t('flow.invalid', lang) });
        default:
          return this.form(ctx, { error_message: this.t('flow.try_again', lang) });
      }
    }
  }

  private form(
    ctx: NonNullable<Awaited<ReturnType<FlowsService['resolveToken']>>>,
    extra: Record<string, unknown> = {},
  ): FlowResponse {
    const lang = ctx.lang;
    return {
      screen: 'QUOTE_FORM',
      data: {
        ...this.summary(ctx),
        title: this.t('flow.form_title', lang),
        rate_label: this.t('flow.rate_label', lang),
        qty_label: this.t('flow.qty_label', lang),
        availability_label: this.t('flow.availability_label', lang),
        remarks_label: this.t('flow.remarks_label', lang),
        availability_options: AVAILABILITY.map((id) => ({
          id,
          title: this.t(`flow.availability.${id}`, lang),
        })),
        error_message: '',
        ...extra,
      },
    };
  }

  private closed(lang: Lang, kind: 'closed' | 'blocked'): FlowResponse {
    return { screen: 'CLOSED', data: { message: this.t(`flow.${kind}`, lang) } };
  }

  private summary(ctx: NonNullable<Awaited<ReturnType<FlowsService['resolveToken']>>>) {
    return {
      req_no: ctx.number,
      route: ctx.route,
      vehicle: ctx.vehicle,
      qty: ctx.qty,
      deadline: ctx.deadlineText,
    };
  }

  private echo(data?: Record<string, unknown>) {
    const pick = (k: string) => (data && data[k] !== undefined ? { [k]: data[k] } : {});
    return {
      ...pick('rate'),
      ...pick('qty_available'),
      ...pick('availability'),
      ...pick('remarks'),
    };
  }

  /** Rate, quantity and availability of the form; the first problem becomes the localised `error_message`. */
  private parseInput(
    d: Record<string, unknown>,
    ctx: { lang: Lang; qty: number; maxRupees: number },
  ):
    | { rupees: number; qty: number; availability: Availability; remarks?: string }
    | { errorMessage: string } {
    const rupees = Number(String(d['rate'] ?? '').replace(/[,\s₹]/g, ''));
    if (!Number.isInteger(rupees) || rupees < MIN_RATE_RUPEES || rupees > ctx.maxRupees)
      return {
        errorMessage: this.t('flow.rate_range', ctx.lang, {
          min: MIN_RATE_RUPEES.toLocaleString('en-IN'),
          max: ctx.maxRupees.toLocaleString('en-IN'),
        }),
      };
    const availability = String(d['availability'] ?? 'NOW') as Availability;
    if (!AVAILABILITY.includes(availability))
      return { errorMessage: this.t('flow.invalid', ctx.lang) };
    const qty =
      d['qty_available'] === undefined || d['qty_available'] === ''
        ? 1
        : Number(d['qty_available']);
    if (availability !== 'NOT_AVAILABLE' && (!Number.isInteger(qty) || qty < 1 || qty > ctx.qty))
      return { errorMessage: this.t('flow.qty_range', ctx.lang, { max: ctx.qty }) };
    const remarks =
      typeof d['remarks'] === 'string' && d['remarks'].trim()
        ? d['remarks'].trim().slice(0, 300)
        : undefined;
    return { rupees, qty: availability === 'NOT_AVAILABLE' ? 0 : qty, availability, remarks };
  }

  /** Token -> vendor + requirement summary. Null for an unknown, expired or non-Flow token. */
  private async resolveToken(token?: string) {
    if (!token || token.length < 8 || token.length > 200) return null;
    const row = await this.prisma.quoteToken.findUnique({
      where: { tokenHash: createHash('sha256').update(token).digest('hex') },
      include: { vendor: { select: { id: true, language: true, status: true } } },
    });
    if (!row || row.purpose !== 'WA_FLOW' || row.expiresAt.getTime() <= Date.now()) return null;
    const lang: Lang = row.vendor.language === 'HI' ? 'hi' : 'en';
    const maxRupees = Math.floor(
      (await this.settings.get('quote.maxRatePaise').catch(() => 50_000_000)) / 100,
    );
    const fmt = (d: Date | null) =>
      d
        ? new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
            timeZone: 'Asia/Kolkata',
            day: '2-digit',
            month: 'short',
            hour: 'numeric',
            minute: '2-digit',
            hour12: true,
          }).format(d)
        : '-';
    if (row.placementId) {
      const p = await this.prisma.placement.findUnique({
        where: { id: row.placementId },
        select: {
          number: true,
          status: true,
          qtyRequired: true,
          deadlineAt: true,
          route: {
            select: { origin: { select: { name: true } }, destination: { select: { name: true } } },
          },
          vehicleType: { select: { name: true } },
        },
      });
      if (!p) return null;
      const open =
        ['POSTED', 'QUOTES_RECEIVED'].includes(p.status) && p.deadlineAt.getTime() > Date.now();
      return {
        kind: 'placement' as const,
        requirementId: row.placementId,
        vendorId: row.vendorId,
        lang,
        number: p.number,
        route: `${p.route.origin.name} → ${p.route.destination.name}`,
        vehicle: p.vehicleType.name,
        qty: p.qtyRequired,
        deadlineText: fmt(p.deadlineAt),
        open,
        maxRupees,
      };
    }
    if (!row.enquiryId) return null;
    const e = await this.prisma.enquiry.findUnique({
      where: { id: row.enquiryId },
      select: {
        number: true,
        status: true,
        quoteDeadlineAt: true,
        enquiryLines: {
          orderBy: { lineNo: 'asc' },
          select: {
            qty: true,
            route: {
              select: {
                origin: { select: { name: true } },
                destination: { select: { name: true } },
              },
            },
            vehicleType: { select: { name: true } },
          },
        },
      },
    });
    const line = e?.enquiryLines[0];
    if (!e || !line) return null;
    const open =
      ['POSTED', 'QUOTING'].includes(e.status) &&
      (!e.quoteDeadlineAt || e.quoteDeadlineAt.getTime() > Date.now());
    return {
      kind: 'enquiry' as const,
      requirementId: row.enquiryId,
      vendorId: row.vendorId,
      lang,
      number: e.number,
      route: `${line.route.origin.name} → ${line.route.destination.name}`,
      vehicle: line.vehicleType.name,
      qty: line.qty,
      deadlineText: fmt(e.quoteDeadlineAt),
      // a multi-line enquiry cannot be quoted from one form (the quote needs a line): the vendor is sent to the app
      open: open && e.enquiryLines.length === 1,
      maxRupees,
    };
  }
}
