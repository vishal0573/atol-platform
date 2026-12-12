import { Injectable } from '@nestjs/common';
import { Language, Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SettingsService } from '../config/settings.service';
import { FileStoreService } from '../files/file-store.service';
import type {
  CreateHelpVideoDto,
  TourQueryDto,
  UpdateHelpVideoDto,
  VideoQueryDto,
} from './dto/help.dto';
import { LIST_CAP } from '../../common/dto/query-caps';

interface TourStep {
  n: number;
  screen: string;
  hi: string;
  en: string;
}

const MAX_VIDEO_BYTES = 100 * 1_048_576;

@Injectable()
export class HelpService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly files: FileStoreService,
  ) {}

  /** `help.helpdeskPhone` for the "Call helpdesk" button (US-M23-02). */
  async helpdesk() {
    const phone = await this.settings.get('help.helpdeskPhone');
    return { phone: phone || null };
  }

  // ------------------------------------------------------------------ videos

  private videoView(v: Prisma.HelpVideoGetPayload<object>) {
    return {
      id: v.id,
      screenKey: v.screenKey,
      language: v.language,
      title: v.title,
      url: v.url,
      hasFile: !!v.fileId,
      isActive: v.isActive,
    };
  }

  /** Active videos for a screen, in the caller's language first (any signed-in person). */
  async videos(q: VideoQueryDto, user: AuthUser) {
    const rows = await this.prisma.helpVideo.findMany({
      where: {
        isActive: true,
        ...(q.screenKey ? { screenKey: q.screenKey } : {}),
        OR: [{ url: { not: null } }, { fileId: { not: null } }],
      },
      orderBy: { screenKey: 'asc' },
    });
    const mine: Language = user.language === 'hi' ? 'HI' : 'EN';
    // one video per screen: the caller's language, else the other
    const byScreen = new Map<string, (typeof rows)[number]>();
    for (const r of rows) {
      const cur = byScreen.get(r.screenKey);
      if (!cur || (r.language === mine && cur.language !== mine)) byScreen.set(r.screenKey, r);
    }
    return { data: [...byScreen.values()].map((v) => this.videoView(v)) };
  }

  async adminVideos() {
    const rows = await this.prisma.helpVideo.findMany({
      take: LIST_CAP,
      orderBy: [{ screenKey: 'asc' }, { language: 'asc' }],
    });
    return { data: rows.map((v) => this.videoView(v)) };
  }

  async createVideo(dto: CreateHelpVideoDto, user: AuthUser) {
    const exists = await this.prisma.helpVideo.findUnique({
      where: { screenKey_language: { screenKey: dto.screenKey, language: dto.language } },
      select: { id: true },
    });
    if (exists) throw new AppException('DUPLICATE');
    const row = await this.prisma.helpVideo.create({
      data: {
        screenKey: dto.screenKey,
        language: dto.language,
        title: dto.title,
        url: dto.url,
        isActive: dto.isActive ?? true,
        createdBy: user.id,
      },
    });
    await this.audit.record({
      action: 'CREATE',
      entity: 'HelpVideo',
      entityId: row.id,
      actorId: user.id,
      after: { screenKey: row.screenKey, language: row.language },
    });
    return this.videoView(row);
  }

  async updateVideo(id: string, dto: UpdateHelpVideoDto, user: AuthUser) {
    const before = await this.prisma.helpVideo.findUnique({ where: { id } });
    if (!before) throw new AppException('NOT_FOUND');
    const row = await this.prisma.helpVideo.update({
      where: { id },
      data: {
        ...(dto.title ? { title: dto.title } : {}),
        ...(dto.url !== undefined ? { url: dto.url } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'HelpVideo',
      entityId: id,
      actorId: user.id,
      before: { title: before.title, url: before.url, isActive: before.isActive },
      after: { title: row.title, url: row.url, isActive: row.isActive },
    });
    return this.videoView(row);
  }

  async uploadVideo(
    id: string,
    file: { buffer: Buffer; originalname: string } | undefined,
    user: AuthUser,
  ) {
    const before = await this.prisma.helpVideo.findUnique({ where: { id } });
    if (!before) throw new AppException('NOT_FOUND');
    const kind = this.files.validate(file?.buffer, file?.originalname ?? '', MAX_VIDEO_BYTES, [
      'mp4',
    ]);
    const stored = await this.files.save({
      buffer: file!.buffer,
      fileName: file!.originalname,
      kind,
      fileKind: 'HELP_VIDEO',
      folder: 'help',
      entityType: 'HelpVideo',
      entityId: id,
      createdBy: user.id,
    });
    const row = await this.prisma.helpVideo.update({ where: { id }, data: { fileId: stored.id } });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'HelpVideo',
      entityId: id,
      actorId: user.id,
      after: { fileId: stored.id, sizeBytes: Number(stored.sizeBytes) },
    });
    return this.videoView(row);
  }

  async videoFile(id: string) {
    const v = await this.prisma.helpVideo.findFirst({ where: { id, isActive: true } });
    if (!v?.fileId) throw new AppException('NOT_FOUND');
    return this.files.read(v.fileId);
  }

  // ------------------------------------------------------------------ tours

  /** Tour for the app and the caller's role family; `seen` is per user, `?force` returns it even when seen (re-open). */
  async currentTour(q: TourQueryDto, user: AuthUser) {
    const roleKey = this.roleKey(q.app, user);
    const tour = await this.prisma.helpTour.findFirst({
      where: { app: q.app, isActive: true, roleKey: { in: [roleKey, 'all'] } },
      orderBy: { roleKey: 'desc' },
    });
    if (!tour) return { tour: null };
    const state = await this.prisma.userHelpState.findUnique({
      where: { userId_tourCode: { userId: user.id, tourCode: tour.code } },
    });
    const seen = !!state && state.version >= tour.version;
    const lang = q.lang ?? (user.language === 'hi' ? 'hi' : 'en');
    const steps = (tour.steps as unknown as TourStep[]).map((s) => ({
      n: s.n,
      screen: s.screen,
      text: s[lang],
    }));
    return {
      tour: {
        code: tour.code,
        version: tour.version,
        seen,
        status: state?.status ?? null,
        show: !seen || q.force === true,
        steps,
        helpdeskPhone: (await this.helpdesk()).phone,
      },
    };
  }

  private roleKey(app: string, user: AuthUser): string {
    if (app === 'partner') return 'vendor';
    if (app === 'team') {
      const mkt = user.roles.some((r) => r === 'MKT_EXEC');
      return mkt ? 'mkt' : 'ops';
    }
    return 'all';
  }

  /** Records that the tour was finished or skipped (idempotent). */
  async finishTour(code: string, status: 'DONE' | 'SKIPPED', user: AuthUser) {
    const tour = await this.prisma.helpTour.findUnique({ where: { code } });
    if (!tour || !tour.isActive) throw new AppException('NOT_FOUND');
    const row = await this.prisma.userHelpState.upsert({
      where: { userId_tourCode: { userId: user.id, tourCode: code } },
      create: {
        userId: user.id,
        tourCode: code,
        version: tour.version,
        status,
        createdBy: user.id,
      },
      update: { version: tour.version, status, seenAt: new Date() },
    });
    return { code, status: row.status, seenAt: row.seenAt };
  }
}
