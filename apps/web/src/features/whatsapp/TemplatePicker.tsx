import { InfoCircleOutlined, SendOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Form, Input, Modal, Select, Skeleton, Space, Typography } from 'antd';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { StatusChip } from '@/components/StatusChip';
import { useBp } from '@/hooks/useBp';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { bodyVariables, previewTemplate, useTemplates, type Template } from './api';

export const templateStatusKey = (s: Template['providerStatus']) => s.toLowerCase() as 'draft';

const renderLocal = (body: string, vars: Record<string, string>) =>
  body.replace(/{{\s*(\w+)\s*}}/g, (m, k: string) => vars[k]?.trim() || m);

/** Pick the variant of each template code in the contact's language, else English. */
export function pickVariants(rows: Template[], language: 'EN' | 'HI'): Template[] {
  const byCode = new Map<string, Template>();
  for (const r of rows) {
    const cur = byCode.get(r.code);
    if (!cur || (r.language === language && cur.language !== language)) byCode.set(r.code, r);
  }
  return [...byCode.values()].sort((a, b) => a.code.localeCompare(b.code));
}

/**
 * Template sender for a closed 24 h window (US-M17-04). Only APPROVED templates can be chosen:
 * the others are listed but disabled with the reason, so people understand why.
 */
export function TemplatePicker({
  language,
  onSend,
  onClose,
  hint,
}: {
  language: 'EN' | 'HI';
  onSend: (code: string, vars: Record<string, string>) => Promise<unknown>;
  onClose: () => void;
  hint?: string;
}) {
  const { t } = useTranslation();
  const bp = useBp();
  const list = useTemplates({ category: 'UTILITY', pageSize: 100 });
  const [code, setCode] = useState<string>();
  const [vars, setVars] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const variants = useMemo(
    () => pickVariants(list.data?.data ?? [], language),
    [list.data, language],
  );
  const tpl = variants.find((v) => v.code === code);
  const names = tpl ? (tpl.variables.length ? tpl.variables : bodyVariables(tpl.body)) : [];
  const dVars = useDebouncedValue(vars, 400);
  const approved = !!tpl && tpl.providerStatus === 'APPROVED' && tpl.isActive;
  const preview = useQuery({
    queryKey: ['wa', 'preview', tpl?.id, dVars],
    enabled: !!tpl,
    retry: false,
    meta: { silent: true },
    queryFn: () => previewTemplate(tpl!.id, dVars),
  });
  const filled = names.every((n) => (vars[n] ?? '').trim() !== '');
  const text = preview.data?.body ?? (tpl ? renderLocal(tpl.body, vars) : '');
  const forbidden = list.isError && toAppError(list.error).status === 403;

  const send = async () => {
    if (!tpl || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSend(tpl.code, vars);
    } catch (e) {
      setError(errorMessage(toAppError(e)));
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title={t('wa.picker.title')}
      onCancel={() => !busy && onClose()}
      maskClosable={false}
      width={bp === 'xs' ? '100%' : 560}
      style={bp === 'xs' ? { top: 0, maxWidth: '100vw', margin: 0, paddingBottom: 0 } : undefined}
      footer={[
        <Button key="c" disabled={busy} onClick={onClose}>
          {t('common.button.cancel')}
        </Button>,
        <Button
          key="s"
          type="primary"
          icon={<SendOutlined />}
          loading={busy}
          disabled={!approved || !filled}
          onClick={() => void send()}
        >
          {t('wa.picker.send')}
        </Button>,
      ]}
    >
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        message={hint ?? t('wa.picker.why')}
        description={t('wa.picker.approved_only')}
      />
      {list.isPending ? (
        <Skeleton active />
      ) : forbidden ? (
        <Alert type="warning" showIcon message={t('wa.picker.no_access')} />
      ) : list.isError ? (
        <Alert
          type="error"
          showIcon
          message={t('state.error.generic')}
          action={
            <Button size="small" onClick={() => void list.refetch()}>
              {t('state.error.retry')}
            </Button>
          }
        />
      ) : variants.length === 0 ? (
        <Alert type="warning" showIcon message={t('wa.picker.none')} />
      ) : (
        <Form layout="vertical" requiredMark={false} onSubmitCapture={(e) => e.preventDefault()}>
          <Form.Item label={t('wa.picker.template')}>
            <Select
              showSearch
              optionFilterProp="label"
              value={code}
              onChange={(v) => {
                setCode(v);
                setVars({});
                setError(null);
              }}
              placeholder={t('wa.picker.choose')}
              options={variants.map((v) => {
                const ok = v.providerStatus === 'APPROVED' && v.isActive;
                return {
                  value: v.code,
                  disabled: !ok,
                  label: ok
                    ? v.code
                    : `${v.code} - ${t('wa.picker.not_approved', { status: t(`status.whatsapp_template.${templateStatusKey(v.providerStatus)}`) })}`,
                };
              })}
            />
          </Form.Item>
          {tpl && (
            <>
              <Space style={{ marginBottom: 8 }} wrap>
                <StatusChip
                  entity="whatsapp_template"
                  status={templateStatusKey(tpl.providerStatus)}
                />
                <Typography.Text type="secondary">{t(`wa.lang.${tpl.language}`)}</Typography.Text>
              </Space>
              {names.map((n) => (
                <Form.Item key={n} label={n} style={{ marginBottom: 8 }}>
                  <Input
                    value={vars[n] ?? ''}
                    maxLength={200}
                    onChange={(e) => setVars((v) => ({ ...v, [n]: e.target.value }))}
                    aria-label={n}
                  />
                </Form.Item>
              ))}
              <Typography.Text type="secondary">
                <InfoCircleOutlined /> {t('wa.picker.preview')}
              </Typography.Text>
              <div
                className="wa-preview"
                data-testid="template-preview"
                style={{
                  whiteSpace: 'pre-wrap',
                  padding: 12,
                  marginTop: 4,
                  border: '1px dashed currentColor',
                  borderRadius: 8,
                }}
              >
                {text}
              </div>
              {!filled && (
                <Typography.Text type="secondary">{t('wa.picker.fill_all')}</Typography.Text>
              )}
            </>
          )}
        </Form>
      )}
      {error && (
        <Alert type="error" showIcon role="alert" message={error} style={{ marginTop: 12 }} />
      )}
    </Modal>
  );
}
