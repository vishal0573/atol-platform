import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import {
  FEATURE_FLAGS,
  FLAG_BY_ID,
  FeatureFlagDef,
  isLicensed,
  licensedPhases,
} from './feature-flags.catalogue';
import { SettingsService } from './settings.service';

export interface FeatureFlagView {
  id: string;
  settingKey: string;
  field: string | null;
  phase: number;
  story: string;
  enabled: boolean;
  default: boolean;
  /** True when a stored override exists (the switch was changed from its built-in position). */
  overridden: boolean;
  /** Phase 2 or 3 and not licensed: shown greyed, cannot be switched. */
  locked: boolean;
}

const read = (def: FeatureFlagDef, value: unknown): boolean =>
  def.field ? (value as Record<string, unknown>)?.[def.field] === true : value === true;

/**
 * Feature flags over the settings store (US-M16-10). Reading and switching reuse `SettingsService`, so a switch is
 * validated, audited with old and new value, and visible on every API node within `FLAG_CACHE_TTL_SEC`.
 */
@Injectable()
export class FeatureFlagsService {
  constructor(
    private readonly settings: SettingsService,
    private readonly audit: AuditService,
  ) {}

  private view(def: FeatureFlagDef, value: unknown, dflt: unknown, overridden: boolean) {
    return {
      id: def.id,
      settingKey: def.settingKey,
      field: def.field ?? null,
      phase: def.phase,
      story: def.story,
      enabled: read(def, value),
      default: read(def, dflt),
      overridden: overridden && read(def, value) !== read(def, dflt),
      locked: !isLicensed(def.phase),
    } satisfies FeatureFlagView;
  }

  async list(): Promise<{ data: FeatureFlagView[]; meta: { licensedPhases: number[] } }> {
    const all = new Map((await this.settings.list()).data.map((s) => [s.key, s]));
    const data = FEATURE_FLAGS.map((def) => {
      const s = all.get(def.settingKey);
      return this.view(def, s?.value, s?.default, s?.overridden ?? false);
    });
    return { data, meta: { licensedPhases: licensedPhases() } };
  }

  async toggle(actor: AuthUser, id: string, enabled: boolean, reason?: string) {
    const def = FLAG_BY_ID.get(id);
    if (!def) throw new AppException('NOT_FOUND');
    // Checked on the server, whatever the screen shows (US-M16-10 AC3). Switching off is always allowed (D-96); the
    // same rule runs in `SettingsService`, so every other write path is held to it too.
    if (enabled && !isLicensed(def.phase))
      throw new AppException('FLAG_NOT_LICENSED', { phase: def.phase });
    const target = { scope: 'GLOBAL' as const };
    const current = await this.settings.getOne(def.settingKey, target);
    const before = read(def, current.value);
    if (before !== enabled) {
      const next = def.field
        ? { ...(current.value as Record<string, unknown>), [def.field]: enabled }
        : enabled;
      await this.settings.set(
        actor,
        def.settingKey,
        next,
        target,
        reason ?? `Feature flag ${def.id} ${enabled ? 'on' : 'off'}`,
      );
      await this.audit.record({
        action: 'UPDATE',
        entity: 'FeatureFlag',
        entityId: null,
        actorId: actor.id,
        before: { flag: def.id, settingKey: def.settingKey, enabled: before },
        after: { flag: def.id, settingKey: def.settingKey, enabled },
        reason,
      });
    }
    const fresh = await this.settings.getOne(def.settingKey, target);
    return this.view(def, fresh.value, fresh.default, fresh.source === 'GLOBAL');
  }
}
