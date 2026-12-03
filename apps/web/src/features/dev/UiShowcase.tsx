import { PageContainer } from '@ant-design/pro-components';
import { Button, Card, Col, Divider, Input, Radio, Row, Space, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { AppError } from '@/api/problem';
import { handleApiError, resetErrorDedupe } from '@/api/errorHandler';
import { notify } from '@/app/notify';
import { EmptyState } from '@/components/EmptyState';
import { ErrorState } from '@/components/ErrorState';
import { EscalationBadge } from '@/components/EscalationBadge';
import { Form, FormField, useZodForm } from '@/components/Form';
import { Forbidden } from '@/components/Forbidden';
import { OfflineBanner } from '@/components/OfflineBanner';
import { PageSkeleton } from '@/components/PageSkeleton';
import { QueryState, type QueryLike } from '@/components/QueryState';
import { RateCell } from '@/components/RateCell';
import { StatusChip } from '@/components/StatusChip';
import { STATUS_MAP, type EscalationLevel } from '@/theme';

const demoSchema = z.object({
  name: z.string().trim().min(2, 'val.required'),
  mobile: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'val.mobile'),
});
type DemoValues = z.infer<typeof demoSchema>;

const noop = () => undefined;
const fake = (over: Partial<QueryLike<string[]>>): QueryLike<string[]> => ({
  data: undefined,
  isPending: false,
  isError: false,
  error: null,
  refetch: noop,
  ...over,
});

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card title={title} style={{ marginBottom: 16 }}>
      {children}
    </Card>
  );
}

/** /dev/ui (development builds only): every shared component and state (ATOL-106). */
export default function UiShowcase() {
  const { t } = useTranslation();
  const [mode, setMode] = useState<'ok' | '422' | 'business'>('422');
  const form = useZodForm(demoSchema, { name: '', mobile: '' });

  const submit = async () => {
    await new Promise((r) => setTimeout(r, 600));
    if (mode === '422') {
      throw new AppError({
        status: 422,
        code: 'VALIDATION_FAILED',
        fieldErrors: [{ field: 'mobile', code: 'UNIQUE', message: 'Mobile already used' }],
      });
    }
    if (mode === 'business') throw new AppError({ status: 422, code: 'VENDOR_BLACKLISTED' });
    notify.success(t('ui.form.saved'));
  };

  const demoItems = [1, 2, 3].map((n) => t('ui.query.item', { n }));

  return (
    <PageContainer title={t('ui.title')} subTitle={t('ui.subtitle')}>
      <Section title={t('ui.section.status')}>
        <Space wrap>
          {(Object.keys(STATUS_MAP) as (keyof typeof STATUS_MAP)[]).slice(0, 6).flatMap((entity) =>
            Object.keys(STATUS_MAP[entity])
              .slice(0, 4)
              .map((status) => (
                <StatusChip key={`${entity}.${status}`} entity={entity} status={status as never} />
              )),
          )}
          <StatusChip entity="vendor" status="blacklisted" variant="solid" />
        </Space>
      </Section>

      <Section title={t('ui.section.escalation')}>
        <Space wrap>
          {([0, 1, 2, 3, 4] as EscalationLevel[]).map((l) => (
            <EscalationBadge key={l} level={l} />
          ))}
          <EscalationBadge level={3} compact />
        </Space>
      </Section>

      <Section title={t('ui.section.rate')}>
        <Space split={<Divider type="vertical" />} wrap>
          <span>
            {t('ui.rate.plain')}: <RateCell paise={12500000} />
          </span>
          <span>
            {t('ui.rate.paise')}: <RateCell paise={12345050} showPaise />
          </span>
          <span>
            {t('ui.rate.hidden')}: <RateCell paise={null} />
          </span>
        </Space>
      </Section>

      <Section title={t('ui.section.states')}>
        <Space direction="vertical" style={{ width: '100%' }}>
          <OfflineBanner forceOffline lastUpdated="10:42" />
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Typography.Title level={5}>{t('ui.state_empty_title')}</Typography.Title>
              <EmptyState />
              <EmptyState filtered onClearFilters={noop} />
            </Col>
            <Col xs={24} md={12}>
              <Typography.Title level={5}>{t('ui.state_error_title')}</Typography.Title>
              <ErrorState
                error={
                  new AppError({ status: 500, code: 'INTERNAL_ERROR', requestId: '01JH-DEMO' })
                }
                onRetry={noop}
              />
            </Col>
          </Row>
          <Typography.Title level={5}>{t('ui.state_forbidden_title')}</Typography.Title>
          <Forbidden />
          <PageSkeleton variant="dashboard" />
          <PageSkeleton variant="list" rows={3} />
        </Space>
      </Section>

      <Section title={t('ui.section.query')}>
        <Row gutter={[16, 16]}>
          {(
            [
              ['loading', fake({ isPending: true })],
              ['empty', fake({ data: [] })],
              [
                'error',
                fake({
                  isError: true,
                  error: new AppError({ status: 500, code: 'INTERNAL_ERROR' }),
                }),
              ],
              ['data', fake({ data: demoItems })],
            ] as const
          ).map(([k, q]) => (
            <Col key={k} xs={24} md={12}>
              <Typography.Title level={5}>{t(`ui.query.${k}`)}</Typography.Title>
              <QueryState query={q} skeleton={{ rows: 2 }}>
                {(items) => (
                  <ul>
                    {items.map((i) => (
                      <li key={i}>{i}</li>
                    ))}
                  </ul>
                )}
              </QueryState>
            </Col>
          ))}
          <Col xs={24} md={12}>
            <Typography.Title level={5}>{t('ui.query.no_results')}</Typography.Title>
            <QueryState query={fake({ data: [] })} empty={{ filtered: true, onClearFilters: noop }}>
              {() => null}
            </QueryState>
          </Col>
        </Row>
      </Section>

      <Section title={t('ui.section.form')}>
        <Radio.Group
          value={mode}
          onChange={(e) => setMode(e.target.value)}
          style={{ marginBottom: 16 }}
        >
          <Radio.Button value="ok">OK</Radio.Button>
          <Radio.Button value="422">{t('ui.form.simulate_422')}</Radio.Button>
          <Radio.Button value="business">{t('ui.form.simulate_conflict')}</Radio.Button>
        </Radio.Group>
        <div style={{ maxWidth: 420 }}>
          <Form<DemoValues> form={form} onSubmit={submit} submitLabel={t('common.button.save')}>
            <FormField<DemoValues> name="name" label={t('ui.form.name')} />
            <FormField<DemoValues>
              name="mobile"
              label={t('ui.form.mobile')}
              render={(f, _i, id) => <Input {...f} id={id} inputMode="numeric" maxLength={10} />}
            />
          </Form>
        </div>
      </Section>

      <Section title={t('ui.section.toasts')}>
        <Space wrap>
          <Button
            onClick={() => {
              resetErrorDedupe();
              handleApiError(new AppError({ status: 503, code: 'PROVIDER_UNAVAILABLE' }));
              handleApiError(new AppError({ status: 503, code: 'PROVIDER_UNAVAILABLE' }));
            }}
          >
            {t('ui.toast.error')}
          </Button>
          <Button onClick={() => notify.success(t('ui.form.saved'))}>
            {t('ui.toast.success')}
          </Button>
        </Space>
      </Section>
    </PageContainer>
  );
}
