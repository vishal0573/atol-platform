import { randomBytes } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailAccount, Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import type { Env } from '../../config/env.schema';
import { AuthService } from '../auth/auth.service';
import { SettingsService } from '../config/settings.service';
import { fieldError } from '../requirements/guards';
import { ConnectAccountDto, DisconnectAccountDto, UpdateAccountDto } from './dto/email.dto';
import { EmailAccess } from './email-access.service';
import { EmailSyncService } from './email-sync.service';
import { MailProviders } from './providers/mail-providers';
import { SecretBox } from './secret-box';

const STATE_TTL_SEC = 600;

/** Never leaves the API: tokens and passwords. */
const PUBLIC_FIELDS = {
  id: true,
  address: true,
  displayName: true,
  provider: true,
  ownerEmployeeId: true,
  branchId: true,
  verticalId: true,
  isShared: true,
  isActive: true,
  aiConsent: true,
  autoAck: true,
  defaultSlaMinutes: true,
  lastSyncAt: true,
  lastSyncError: true,
  status: true,
  restricted: true,
  disconnectedAt: true,
  disconnectReason: true,
  initialSyncDone: true,
  createdAt: true,
} satisfies Prisma.EmailAccountSelect;

/** Mailbox connection and settings (M18 US-M18-01, 02, ATOL-501). */
@Injectable()
export class EmailAccountsService {
  private readonly logger = new Logger(EmailAccountsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: EmailAccess,
    private readonly providers: MailProviders,
    private readonly secrets: SecretBox,
    private readonly auth: AuthService,
    private readonly redis: RedisService,
    private readonly config: ConfigService<Env, true>,
    private readonly audit: AuditService,
    private readonly sync: EmailSyncService,
    private readonly settings: SettingsService,
  ) {}

  private assertDomain(address: string): void {
    const domain = address.split('@')[1]?.toLowerCase();
    const allowed = this.config
      .get('EMAIL_ALLOWED_DOMAINS', { infer: true })
      .split(',')
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);
    if (!domain || !allowed.includes(domain)) throw new AppException('EMAIL_DOMAIN_NOT_ALLOWED');
  }

  async list(user: AuthUser) {
    if (!user.permissions.has('email.inbox') && !user.permissions.has('email.connect'))
      throw new AppException('FORBIDDEN');
    const rows = await this.prisma.emailAccount.findMany({
      where: this.access.mailboxWhere(user),
      orderBy: { address: 'asc' },
      select: {
        ...PUBLIC_FIELDS,
        accessGrants: { select: { employeeId: true, canSend: true } },
      },
    });
    const admin = user.permissions.has('email.connect');
    // the per-mailbox acknowledgement toggle only has an effect while the global switch is on
    const autoAckGlobal = await this.settings.get('email.autoAck.enabled');
    return rows.map((r) =>
      admin
        ? { ...r, autoAckGlobal }
        : { ...r, accessGrants: [], lastSyncError: null, autoAckGlobal },
    );
  }

  /**
   * Show the stored password of an IMAP/SMTP mailbox to the administrator who re-entered their own password. OAuth (Zoho) tokens are
   * never shown. The audit entry records who looked, never the secret.
   */
  async revealSecret(
    id: string,
    currentPassword: string,
    user: AuthUser,
  ): Promise<{ secret: string }> {
    const acc = await this.prisma.emailAccount.findUnique({
      where: { id },
      select: { id: true, address: true, provider: true, passwordEnc: true },
    });
    if (!acc) throw new AppException('NOT_FOUND');
    if (acc.provider !== 'IMAP_SMTP' || !acc.passwordEnc)
      throw new AppException('SECRET_NOT_REVEALABLE');
    await this.auth.reauthenticate(user.id, currentPassword);
    const secret = this.secrets.decrypt(acc.passwordEnc);
    await this.audit.record({
      action: 'READ_CONFIDENTIAL',
      entity: 'EmailAccount',
      entityId: acc.id,
      actorId: user.id,
      reason: 'REVEAL_SECRET',
      after: { address: acc.address, field: 'password' },
    });
    return { secret };
  }

  /** Step 1: consent URL for Zoho (state kept 10 minutes), or direct creation for the IMAP/SMTP fallback. */
  async connect(dto: ConnectAccountDto, user: AuthUser) {
    const address = dto.address.trim().toLowerCase();
    this.assertDomain(address);
    if (dto.branchId) await this.assertBranchExists(dto.branchId);
    if (dto.ownerEmployeeId) await this.assertEmployee(dto.ownerEmployeeId);
    const kind = dto.provider ?? 'ZOHO_API';
    const provider = this.providers.byKind(kind);
    if (kind === 'IMAP_SMTP') {
      if (!dto.imapHost || !dto.smtpHost || !dto.password) throw fieldError('imapHost', 'REQUIRED');
      const row = await this.prisma.emailAccount.upsert({
        where: { address },
        create: {
          address,
          displayName: dto.displayName,
          provider: 'IMAP_SMTP',
          imapHost: dto.imapHost,
          smtpHost: dto.smtpHost,
          passwordEnc: this.secrets.encrypt(dto.password),
          branchId: dto.branchId,
          ownerEmployeeId: dto.ownerEmployeeId,
          createdBy: user.id,
        },
        update: {
          provider: 'IMAP_SMTP',
          imapHost: dto.imapHost,
          smtpHost: dto.smtpHost,
          passwordEnc: this.secrets.encrypt(dto.password),
          status: 'CONNECTED',
          isActive: true,
          disconnectedAt: null,
          disconnectReason: null,
          lastSyncError: null,
        },
        select: PUBLIC_FIELDS,
      });
      await this.audit.record({
        action: 'CREATE',
        entity: 'EmailAccount',
        entityId: row.id,
        after: { address, provider: 'IMAP_SMTP', action: 'connect' },
      });
      return { account: row, authUrl: null };
    }
    const state = randomBytes(24).toString('base64url');
    await this.redis.cache.set(
      `email:oauth:${state}`,
      JSON.stringify({
        userId: user.id,
        address,
        displayName: dto.displayName ?? null,
        branchId: dto.branchId ?? null,
        ownerEmployeeId: dto.ownerEmployeeId ?? null,
      }),
      'EX',
      STATE_TTL_SEC,
    );
    return { account: null, authUrl: provider.authUrl?.(state) ?? null, state };
  }

  /** Step 2: provider redirects back with `code` and `state`. Returns the URL the browser continues to. */
  async callback(
    code: string | undefined,
    state: string | undefined,
    error?: string,
  ): Promise<string> {
    const base = this.config.get('APP_BASE_URL', { infer: true }).replace(/\/$/, '');
    const done = (r: string) => `${base}/settings/email?connect=${r}`;
    if (!state) return done('invalid');
    const key = `email:oauth:${state}`;
    const raw = await this.redis.cache.get(key);
    if (!raw) return done('expired');
    await this.redis.cache.del(key);
    if (error || !code) return done('denied');
    const st = JSON.parse(raw) as {
      userId: string;
      address: string;
      displayName: string | null;
      branchId: string | null;
      ownerEmployeeId: string | null;
    };
    try {
      const provider = this.providers.byKind('ZOHO_API');
      const acc = await provider.connect!(code);
      const address = acc.address.toLowerCase();
      this.assertDomain(address);
      if (address !== st.address) return done('mismatch');
      const data = {
        provider: 'ZOHO_API' as const,
        zohoAccountId: acc.providerAccountId,
        accessTokenEnc: this.secrets.encrypt(acc.accessToken),
        refreshTokenEnc: this.secrets.encrypt(acc.refreshToken),
        tokenExpiresAt: acc.expiresAt,
        status: 'CONNECTED' as const,
        isActive: true,
        disconnectedAt: null,
        disconnectReason: null,
        lastSyncError: null,
      };
      const row = await this.prisma.emailAccount.upsert({
        where: { address },
        create: {
          address,
          displayName: st.displayName,
          branchId: st.branchId,
          ownerEmployeeId: st.ownerEmployeeId,
          createdBy: st.userId,
          ...data,
        },
        update: data,
      });
      await this.audit.record({
        action: 'CREATE',
        entity: 'EmailAccount',
        entityId: row.id,
        actorId: st.userId,
        after: { address, provider: 'ZOHO_API', action: 'connect' },
      });
      return done('ok');
    } catch (e) {
      if (e instanceof AppException && e.code === 'EMAIL_DOMAIN_NOT_ALLOWED') return done('domain');
      this.logger.warn(`mailbox connect failed: ${String(e)}`);
      return done('failed');
    }
  }

  async update(id: string, dto: UpdateAccountDto, user: AuthUser) {
    const before = await this.prisma.emailAccount.findUnique({ where: { id } });
    if (!before) throw new AppException('NOT_FOUND');
    if (dto.branchId) await this.assertBranchExists(dto.branchId);
    if (dto.ownerEmployeeId) await this.assertEmployee(dto.ownerEmployeeId);
    const { grants, ...fields } = dto;
    await this.prisma.$transaction(async (tx) => {
      await tx.emailAccount.update({ where: { id }, data: fields });
      if (grants) {
        await tx.emailAccountAccess.deleteMany({ where: { accountId: id } });
        if (grants.length)
          await tx.emailAccountAccess.createMany({
            data: grants.map((g) => ({
              accountId: id,
              employeeId: g.employeeId,
              canSend: g.canSend,
              createdBy: user.id,
            })),
          });
      }
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'EmailAccount',
          entityId: id,
          before: pick(before, Object.keys(fields)),
          after: { ...fields, ...(grants ? { grants: grants.length } : {}) },
        },
        tx,
      );
    });
    return this.one(id);
  }

  async disconnect(id: string, dto: DisconnectAccountDto, user: AuthUser) {
    const a = await this.prisma.emailAccount.findUnique({ where: { id } });
    if (!a) throw new AppException('NOT_FOUND');
    if (a.status === 'DISCONNECTED') return this.one(id);
    await this.prisma.$transaction(async (tx) => {
      await tx.emailAccount.update({
        where: { id },
        data: {
          status: 'DISCONNECTED',
          isActive: false,
          disconnectedAt: new Date(),
          disconnectReason: dto.reason,
          accessTokenEnc: null,
          refreshTokenEnc: null,
          passwordEnc: null,
        },
      });
      await this.audit.record(
        {
          action: 'DEACTIVATE',
          entity: 'EmailAccount',
          entityId: id,
          before: { status: a.status },
          after: { status: 'DISCONNECTED', action: 'disconnect' },
          reason: dto.reason,
        },
        tx,
      );
    });
    void user;
    return this.one(id);
  }

  async syncNow(id: string) {
    const a = await this.prisma.emailAccount.findUnique({ where: { id } });
    if (!a) throw new AppException('NOT_FOUND');
    if (a.status !== 'CONNECTED') throw new AppException('MAILBOX_NOT_CONNECTED');
    return this.sync.syncAccount(id);
  }

  private async one(id: string) {
    return this.prisma.emailAccount.findUniqueOrThrow({
      where: { id },
      select: { ...PUBLIC_FIELDS, accessGrants: { select: { employeeId: true, canSend: true } } },
    });
  }

  private async assertBranchExists(id: string) {
    if (!(await this.prisma.branch.findUnique({ where: { id }, select: { id: true } })))
      throw fieldError('branchId', 'REF_NOT_FOUND');
  }

  private async assertEmployee(id: string) {
    if (!(await this.prisma.employee.findUnique({ where: { id }, select: { id: true } })))
      throw fieldError('ownerEmployeeId', 'REF_NOT_FOUND');
  }
}

function pick(row: EmailAccount, keys: string[]): Record<string, unknown> {
  const r = row as unknown as Record<string, unknown>;
  return Object.fromEntries(keys.map((k) => [k, r[k]]));
}
