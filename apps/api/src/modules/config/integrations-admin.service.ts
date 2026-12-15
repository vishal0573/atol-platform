import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditService } from '../../common/audit/audit.service';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import type { Env } from '../../config/env.schema';
import { AuthService } from '../auth/auth.service';
import type {
  RevealIntegrationDto,
  SaveIntegrationDto,
  TestIntegrationDto,
} from './dto/integrations.dto';
import { IntegrationSettingsService } from './integration-settings.service';
import { IntegrationTester, type TestResult } from './integration-tester';
import {
  INTEGRATION_DEFS,
  IntegrationsService,
  type IntegrationStatus,
} from './integrations.service';

/** Save, reveal and test for Administration > Integrations (D-114). Saving and revealing need the caller password. */
@Injectable()
export class IntegrationsAdminService {
  constructor(
    private readonly status: IntegrationsService,
    private readonly settings: IntegrationSettingsService,
    private readonly tester: IntegrationTester,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private def(key: string) {
    const def = INTEGRATION_DEFS.find((d) => d.key === key);
    if (!def) throw new AppException('NOT_FOUND');
    return def;
  }

  list(): IntegrationStatus[] {
    return this.status.list();
  }

  async save(key: string, dto: SaveIntegrationDto, user: AuthUser): Promise<IntegrationStatus[]> {
    this.def(key);
    await this.auth.reauthenticate(user.id, dto.currentPassword);
    await this.settings.save(key, dto.values, user.id, dto.reason);
    return this.status.list();
  }

  /** The value in use (saved admin value, else server value) of every secret field that is set, or of one field. */
  async reveal(
    key: string,
    dto: RevealIntegrationDto,
    user: AuthUser,
  ): Promise<{ values: Record<string, string> }> {
    const def = this.def(key);
    const fields = def.fields.filter(
      (f) =>
        (f.type === 'secret' || f.type === 'multiline') && (!dto.field || f.name === dto.field),
    );
    if (fields.length === 0) throw new AppException('SECRET_NOT_REVEALABLE');
    await this.auth.reauthenticate(user.id, dto.currentPassword);
    const values: Record<string, string> = {};
    for (const f of fields) {
      const v = this.config.get(f.name, { infer: true });
      if (v !== undefined && v !== null && v !== '') values[String(f.name)] = String(v);
    }
    await this.audit.record({
      action: 'READ_CONFIDENTIAL',
      entity: 'IntegrationSetting',
      actorId: user.id,
      reason: 'REVEAL_SECRET',
      after: { integration: key, fields: Object.keys(values) },
    });
    return { values };
  }

  async test(key: string, dto: TestIntegrationDto, user: AuthUser): Promise<TestResult> {
    this.def(key);
    const result = await this.tester.run(key, { mobile: dto.mobile, email: dto.email });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'IntegrationSetting',
      actorId: user.id,
      reason: 'TEST_CONNECTION',
      after: { integration: key, ok: result.ok, code: result.code },
    });
    return result;
  }
}
