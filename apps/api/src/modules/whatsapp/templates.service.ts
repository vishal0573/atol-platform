import { Injectable } from '@nestjs/common';
import { Prisma, TemplateCategory } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { paginate } from '../../common/dto/paginate';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ProviderError } from '../messaging/messaging.types';
import { WhatsAppCloudClient } from './core/whatsapp.client';
import { WhatsAppConfig } from './core/whatsapp.config';
import {
  bodyVariables,
  lookupVariable,
  renderBody,
  toMetaSubmission,
} from './domain/template-render';
import {
  CreateTemplateDto,
  PreviewTemplateDto,
  TemplateListQueryDto,
  UpdateTemplateDto,
} from './dto/wa.dto';

const EDITABLE = new Set(['DRAFT', 'REJECTED']);

/** Message template register (M08 US-M08-05, ATOL-427 API): status comes from Meta; only APPROVED ones can be sent. */
@Injectable()
export class TemplatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly client: WhatsAppCloudClient,
    private readonly cfg: WhatsAppConfig,
  ) {}

  list(q: TemplateListQueryDto) {
    const where: Prisma.MessageTemplateWhereInput = {
      ...(q.code ? { code: { contains: q.code, mode: 'insensitive' } } : {}),
      ...(q.language ? { language: q.language } : {}),
      ...(q.status ? { providerStatus: q.status } : {}),
      ...(q.category ? { category: q.category } : {}),
    };
    return paginate(q, ({ skip, take }) =>
      this.prisma.$transaction([
        this.prisma.messageTemplate.findMany({
          where,
          orderBy: [{ code: 'asc' }, { language: 'asc' }],
          skip,
          take,
        }),
        this.prisma.messageTemplate.count({ where }),
      ]),
    ).then((p) => ({ ...p, data: p.data.map(present) }));
  }

  /**
   * Reply-time picker (`wa.reply`): APPROVED and active templates only, with the fields a replier needs. Templates are
   * company-wide message masters (no branch scope, nothing confidential); Meta ids and audit fields stay admin-only.
   */
  async listApproved(q: { language?: 'EN' | 'HI'; category?: TemplateCategory } = {}) {
    const rows = await this.prisma.messageTemplate.findMany({
      where: {
        providerStatus: 'APPROVED',
        isActive: true,
        ...(q.language ? { language: q.language } : {}),
        ...(q.category ? { category: q.category } : {}),
      },
      orderBy: [{ code: 'asc' }, { language: 'asc' }],
      take: 200,
      select: {
        id: true,
        code: true,
        language: true,
        category: true,
        body: true,
        variables: true,
        buttons: true,
      },
    });
    return {
      data: rows.map((r) => ({
        ...r,
        sendable: true,
        variables: r.variables.length ? r.variables : bodyVariables(r.body),
      })),
    };
  }

  /** Preview of an APPROVED template for a replier; any other template is invisible here (404). */
  async previewApproved(id: string, dto: PreviewTemplateDto) {
    const t = await this.prisma.messageTemplate.findFirst({
      where: { id, providerStatus: 'APPROVED', isActive: true },
      select: { id: true },
    });
    if (!t) throw new AppException('NOT_FOUND');
    return this.preview(id, dto);
  }

  async get(id: string) {
    const t = await this.prisma.messageTemplate.findUnique({ where: { id } });
    if (!t) throw new AppException('NOT_FOUND');
    return present(t);
  }

  async create(dto: CreateTemplateDto, user: AuthUser) {
    const exists = await this.prisma.messageTemplate.findUnique({
      where: { code_language: { code: dto.code, language: dto.language } },
      select: { id: true },
    });
    if (exists) throw new AppException('DUPLICATE', { id: exists.id });
    const row = await this.prisma.messageTemplate.create({
      data: {
        code: dto.code,
        language: dto.language,
        category: dto.category,
        body: dto.body,
        variables: bodyVariables(dto.body),
        waTemplateName:
          dto.waTemplateName ?? `atol_${dto.code}_${dto.language === 'HI' ? 'hi' : 'en'}`,
        buttons: dto.buttons as unknown as Prisma.InputJsonValue | undefined,
        providerStatus: 'DRAFT',
        createdBy: user.id,
      },
    });
    await this.audit.record({
      action: 'CREATE',
      entity: 'MessageTemplate',
      entityId: row.id,
      after: row,
    });
    return present(row);
  }

  async update(id: string, dto: UpdateTemplateDto) {
    const t = await this.prisma.messageTemplate.findUnique({ where: { id } });
    if (!t) throw new AppException('NOT_FOUND');
    const touchesContent =
      dto.body !== undefined ||
      dto.category !== undefined ||
      dto.buttons !== undefined ||
      dto.waTemplateName !== undefined;
    if (touchesContent && !EDITABLE.has(t.providerStatus))
      throw new AppException('INVALID_STATE_TRANSITION', { from: t.providerStatus });
    const row = await this.prisma.messageTemplate.update({
      where: { id },
      data: {
        ...(dto.category ? { category: dto.category } : {}),
        ...(dto.body !== undefined ? { body: dto.body, variables: bodyVariables(dto.body) } : {}),
        ...(dto.waTemplateName ? { waTemplateName: dto.waTemplateName } : {}),
        ...(dto.buttons ? { buttons: dto.buttons as unknown as Prisma.InputJsonValue } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'MessageTemplate',
      entityId: id,
      before: t,
      after: row,
    });
    return present(row);
  }

  /** Submits to Meta for review (DRAFT / REJECTED only); the result arrives by webhook. */
  async submit(id: string) {
    const t = await this.prisma.messageTemplate.findUnique({ where: { id } });
    if (!t) throw new AppException('NOT_FOUND');
    if (!EDITABLE.has(t.providerStatus))
      throw new AppException('INVALID_STATE_TRANSITION', { from: t.providerStatus });
    if (!this.cfg.enabled || !this.cfg.wabaId || !this.cfg.accessToken)
      throw new AppException('PROVIDER_UNAVAILABLE');
    let res: { id: string; status: string; category?: string };
    try {
      res = await this.client.submitTemplate(toMetaSubmission(t));
    } catch (e) {
      if (e instanceof ProviderError)
        throw new AppException('PROVIDER_UNAVAILABLE', { code: e.code }, { detail: e.message });
      throw e;
    }
    const row = await this.prisma.messageTemplate.update({
      where: { id },
      data: {
        providerStatus: res.status === 'APPROVED' ? 'APPROVED' : 'PENDING',
        providerTemplateId: res.id,
        providerCategory: res.category?.slice(0, 20),
        rejectionReason: null,
      },
    });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'MessageTemplate',
      entityId: id,
      before: t,
      after: row,
      reason: 'submitted to Meta',
    });
    return present(row);
  }

  async preview(id: string, dto: PreviewTemplateDto) {
    const t = await this.prisma.messageTemplate.findUnique({ where: { id } });
    if (!t) throw new AppException('NOT_FOUND');
    const vars = dto.vars ?? {};
    const names = t.variables.length ? t.variables : bodyVariables(t.body);
    const missing = names.filter((n) => lookupVariable({ vars }, n) === undefined);
    return {
      body: renderBody(t.body, { vars }),
      missing,
      variables: names,
      status: t.providerStatus,
      sendable: t.providerStatus === 'APPROVED' && missing.length === 0,
    };
  }
}

type Row = Awaited<ReturnType<PrismaService['messageTemplate']['findUniqueOrThrow']>>;

/** API view: adds the cost warning when Meta approved a different category than requested. */
function present(t: Row) {
  return {
    ...t,
    sendable: t.providerStatus === 'APPROVED' && t.isActive,
    categoryMismatch: !!t.providerCategory && t.providerCategory !== t.category,
  };
}
