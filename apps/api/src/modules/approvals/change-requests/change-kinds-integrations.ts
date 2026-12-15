import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import type { AuthUser } from '../../../common/auth-user';
import { AppException } from '../../../common/exceptions/app.exception';
import { SecretBox } from '../../email/secret-box';
import { IntegrationSettingsService } from '../../config/integration-settings.service';
import {
  INTEGRATION_DEFS,
  IntegrationsService,
  maskSecret,
} from '../../config/integrations.service';
import {
  parsePayload,
  uuidFromKey,
  type ApplyContext,
  type ChangeDiff,
  type ChangeKind,
  type PreparedChange,
} from './change-kinds';

/** A value as stored in a pending request: secrets are sealed with SecretBox, never kept in plain text. */
const sealed = z.object({ enc: z.string().min(1).max(60_000) }).strict();
const schema = z.object({
  integration: z.string().min(1).max(40),
  values: z.record(z.string().max(80), z.union([z.string().max(20_000), z.null(), sealed])),
});
type Stored = Record<string, string | null | { enc: string }>;

/**
 * `PUT /admin/integrations/:key` sent for approval by an MD / Director (D-95, D-114). Payload `{ integration, values }`, the
 * body of the direct route without the password. Secret values are encrypted inside the stored request and shown to the
 * approver masked (last 4 characters); the approver applies them through the normal save, which audits field names only.
 */
@Injectable()
export class IntegrationSettingsKind implements ChangeKind {
  readonly kind = 'INTEGRATION_SETTINGS';
  readonly permission = 'config.manage';

  constructor(
    private readonly settings: IntegrationSettingsService,
    private readonly box: SecretBox,
    private readonly status: IntegrationsService,
  ) {}

  private isSecret(integration: string, name: string): boolean {
    const f = INTEGRATION_DEFS.find((d) => d.key === integration)?.fields.find(
      (x) => x.name === name,
    );
    return f?.type === 'secret' || f?.type === 'multiline';
  }

  private open(values: Stored): Record<string, string | null> {
    return Object.fromEntries(
      Object.entries(values).map(([k, v]) => [
        k,
        v !== null && typeof v === 'object' ? this.box.decrypt(v.enc) : v,
      ]),
    );
  }

  async validate(_user: AuthUser, raw: unknown): Promise<PreparedChange> {
    const p = parsePayload(schema, raw);
    if (!INTEGRATION_DEFS.some((d) => d.key === p.integration))
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'payload.integration', code: 'REF_NOT_FOUND' }],
      });
    let plain: Record<string, string | null>;
    try {
      plain = this.open(p.values);
    } catch {
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'payload.values', code: 'INVALID_FORMAT' }],
      });
    }
    this.settings.check(p.integration, plain);
    const values: Stored = {};
    for (const [k, v] of Object.entries(p.values)) {
      if (v === null || typeof v === 'object' || !this.isSecret(p.integration, k)) values[k] = v;
      else values[k] = v === '' ? null : { enc: this.box.encrypt(v.trim()) };
    }
    const data = { integration: p.integration, values };
    const { label, diff } = await this.describe(data);
    if (diff.length === 0)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'payload', code: 'NO_CHANGE' }],
      });
    return {
      data,
      entityType: 'IntegrationSetting',
      entityId: uuidFromKey(`integration:${p.integration}`),
      label,
      diff,
    };
  }

  async describe(data: Record<string, unknown>): Promise<{ label: string; diff: ChangeDiff[] }> {
    const integration = String(data['integration']);
    const values = (data['values'] ?? {}) as Stored;
    const now = this.status.list().find((i) => i.key === integration);
    const diff: ChangeDiff[] = [];
    for (const [name, v] of Object.entries(values)) {
      const field = now?.fields.find((f) => f.name === name);
      const before = field?.hint ?? null;
      if (this.isSecret(integration, name)) {
        let after: string | null = null;
        if (v !== null && typeof v === 'object') {
          try {
            after = maskSecret(this.box.decrypt(v.enc));
          } catch {
            after = '••••';
          }
        }
        diff.push({ field: name, before, after });
        continue;
      }
      const after = v === null || v === '' ? null : String(v);
      if (after !== before) diff.push({ field: name, before, after });
    }
    return { label: integration, diff };
  }

  async apply(approver: AuthUser, data: Record<string, unknown>, ctx: ApplyContext) {
    const integration = String(data['integration']);
    await this.settings.save(
      integration,
      this.open((data['values'] ?? {}) as Stored),
      approver.id,
      `change request ${ctx.requestId}`,
    );
    return { integration };
  }
}
