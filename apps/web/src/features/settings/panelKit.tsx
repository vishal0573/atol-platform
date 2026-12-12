import { UnitInputNumber } from '@/components/UnitInputNumber';
import { useMutation } from '@tanstack/react-query';
import { App, Button, Card, Space, Tag, Typography } from 'antd';
import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { vmsg } from '@/components/Form';
import { CHANGE_SENT, type SettingEntry } from './api';
import { localFieldName, type SettingScope } from './registry';
/** Remount a card when its stored value or the viewed scope changes, so the form shows what was saved. */
export const vkey = (ctx: PanelCtx, key: string) =>
  `${key}:${ctx.scope}:${JSON.stringify(ctx.entries.get(key)?.value)}`;

export interface PanelCtx {
  scope: SettingScope;
  entries: Map<string, SettingEntry>;
  save: (key: string, value: unknown) => Promise<unknown>;
  reset: (key: string) => Promise<unknown>;
}

/** Re-throws API field errors under the form's own field names (server field = `<key>.<path>`). */
export function useSaver(ctx: PanelCtx, key: string, fallbackField: string) {
  const { t } = useTranslation();
  return async (
    value: unknown,
    form: { setError: (n: never, e: { type: string; message: string }) => void },
  ) => {
    try {
      const res = await ctx.save(key, value);
      notify.success(
        res === CHANGE_SENT ? t('approvals.msg.requested') : t('settings.toast.saved'),
      );
    } catch (e) {
      const err = toAppError(e);
      if (err.status === 422 && err.fieldErrors.length) {
        err.fieldErrors.forEach((fe) => {
          const name = localFieldName(key, fe.field, fallbackField);
          const msgKey = `val.${fe.code.toLowerCase()}`;
          form.setError(name as never, { type: 'server', message: vmsg(msgKey, fe.params) });
        });
        return;
      }
      throw e;
    }
  };
}

// ------------------------------------------------------------------ card shell

export function SettingShell({
  ctx,
  settingKey,
  title,
  description,
  children,
}: {
  ctx: PanelCtx;
  settingKey: string;
  title: ReactNode;
  description?: ReactNode;
  children: (disabled: boolean) => ReactNode;
}) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const entry = ctx.entries.get(settingKey);
  const branchCapable = entry?.scopes.includes('BRANCH') ?? false;
  const locked = ctx.scope === 'BRANCH' && !branchCapable;
  const reset = useMutation({
    mutationFn: () => ctx.reset(settingKey),
    onSuccess: (res) =>
      notify.success(
        res === CHANGE_SENT ? t('approvals.msg.requested') : t('settings.toast.reset'),
      ),
  });
  if (!entry) return null;

  const source =
    entry.source === 'BRANCH'
      ? 'settings.source.branch'
      : entry.source === 'GLOBAL'
        ? ctx.scope === 'BRANCH'
          ? 'settings.source.inherited'
          : 'settings.source.custom'
        : 'settings.source.default';

  return (
    <Card
      size="small"
      title={title}
      extra={
        <Space wrap>
          <Tag>{t(source)}</Tag>
          {entry.overridden && !locked && (
            <Button
              size="small"
              loading={reset.isPending}
              onClick={() =>
                modal.confirm({
                  title: t('settings.reset.title'),
                  content: t(
                    ctx.scope === 'BRANCH'
                      ? 'settings.reset.body_branch'
                      : 'settings.reset.body_global',
                  ),
                  okText: t('settings.reset.button'),
                  cancelText: t('common.button.cancel'),
                  onOk: () => reset.mutateAsync().catch(() => undefined),
                })
              }
            >
              {t('settings.reset.button')}
            </Button>
          )}
        </Space>
      }
    >
      {description && (
        <Typography.Paragraph type="secondary" style={{ marginTop: 0 }}>
          {description}
        </Typography.Paragraph>
      )}
      {locked && (
        <Typography.Paragraph type="warning">
          {t('settings.company_wide_only')}
        </Typography.Paragraph>
      )}
      {children(locked)}
    </Card>
  );
}

export const grid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
  gap: '0 16px',
};

export const NumberInput = ({
  f,
  invalid,
  id,
  unit,
  disabled,
}: {
  f: { value: unknown; onChange: (v: unknown) => void; onBlur: () => void };
  invalid: boolean;
  id: string;
  unit?: string;
  disabled?: boolean;
}) => (
  <UnitInputNumber
    id={id}
    value={f.value as number | null}
    onChange={f.onChange}
    onBlur={f.onBlur}
    status={invalid ? 'error' : undefined}
    unit={unit}
    inputMode="numeric"
    precision={0}
    disabled={disabled}
    style={{ width: '100%' }}
  />
);
