import { ArrowLeftOutlined, SendOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Form as AntForm,
  Input,
  InputNumber,
  Modal,
  Radio,
  Row,
  Space,
  Typography,
} from 'antd';
import { useState } from 'react';
import { FormProvider } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { toAppError } from '@/api/problem';
import { FormField, useZodForm } from '@/components/Form';
import { PageSkeleton } from '@/components/PageSkeleton';
import { ErrorState } from '@/components/ErrorState';
import { MoneyInput } from '@/components/MoneyInput';
import { demandKeys, ifMatch, type RecipientPreview } from '@/features/enquiries/api';
import { CargoTag } from '@/features/enquiries/CargoTag';
import { CargoFields } from '@/features/enquiries/CargoFields';
import { DateTimeInput } from '@/features/enquiries/fields';
import { applyDemandErrors } from '@/features/enquiries/formErrors';
import { ClientSelect, RoutePicker, VehicleTypeSelect } from '@/features/enquiries/pickers';
import { RecipientReview } from '@/features/enquiries/RecipientReview';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { useOptions } from '@/hooks/useOptions';
import { formatDateTime } from '@/lib/dates';
import { useAuthStore } from '@/stores/authStore';
import { placementBody, placementSchema, type PlacementFormValues } from './schemas';
import type { Placement } from './api';

interface Pending {
  warnings: string[];
  duplicates: string[];
}

/**
 * W-PLC-02: post a placement on one screen. Step 1 is the form; step 2 shows who will receive it
 * (own fleet, owners, brokers, with match reasons) so people can be removed before sending.
 */
export default function PlacementFormPage() {
  const { t } = useTranslation();
  const priorityOptions = useOptions('PRIORITY');
  const navigate = useNavigate();
  const canClientRate = useAuthStore((s) => !!s.me?.fieldGroups?.includes('client_rate'));
  const [draft, setDraft] = useState<Placement | null>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [messages, setMessages] = useState<string[]>([]);
  const form = useZodForm(placementSchema, {
    clientId: '',
    route: {},
    vehicleTypeId: '',
    qtyRequired: 1,
    loadingAt: undefined,
    loadingPoint: '',
    unloadingPoint: '',
    priority: 'NORMAL',
    clientRate: null,
    remarks: '',
    loadType: 'FTL',
    cargoClass: 'STANDARD',
    cargoWeightT: null,
  } as unknown as PlacementFormValues);

  const save = useIdempotentMutation<Record<string, unknown>, Placement>({
    mutationFn: async (body, config) =>
      draft
        ? (
            await api.patch<Placement>(
              `/placements/${draft.id}`,
              { ...body, version: draft.version },
              ifMatch(draft.version, config),
            )
          ).data
        : (await api.post<Placement>('/placements', body, config)).data,
    invalidate: [demandKeys.placements as unknown as string[]],
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setMessages([]);
    try {
      const body = placementBody(values, canClientRate) as Record<string, unknown>;
      if (draft) {
        // client cannot be changed on an existing draft
        delete body['clientId'];
      }
      const saved = await save.mutateAsync(body);
      setDraft(saved);
      setStep(2);
    } catch (e) {
      setMessages(applyDemandErrors(form, e).messages);
    }
  });
  const submitting = form.formState.isSubmitting || save.isPending;

  if (step === 2 && draft) {
    return (
      <PageContainer title={t('plc.review.title')}>
        <ReviewStep
          draft={draft}
          onBack={() => setStep(1)}
          onDone={(id) => navigate(`/placements/${id}`, { replace: true })}
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer title={t('plc.form.title')}>
      <FormProvider {...form}>
        <AntForm
          layout="vertical"
          requiredMark={false}
          disabled={submitting}
          noValidate
          onSubmitCapture={(e) => {
            e.preventDefault();
            if (!submitting) void onSubmit(e);
          }}
        >
          {messages.length > 0 && (
            <Alert
              type="error"
              showIcon
              role="alert"
              style={{ marginBottom: 16 }}
              message={t('enq.form.server_errors')}
              description={
                <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                  {messages.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              }
            />
          )}
          <Card size="small" title={t('plc.form.section_load')} style={{ marginBottom: 16 }}>
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <FormField
                  name="clientId"
                  label={t('enq.field.client')}
                  render={(f, invalid, id) => (
                    <ClientSelect
                      id={id}
                      value={f.value}
                      onChange={(v) => f.onChange(v ?? '')}
                      onBlur={f.onBlur}
                      invalid={invalid}
                      disabled={!!draft}
                      seed={draft ? draft.client : undefined}
                    />
                  )}
                />
              </Col>
              <Col xs={24}>
                <FormField
                  name="route"
                  label={t('enq.field.route')}
                  render={(f, invalid) => (
                    <RoutePicker
                      value={f.value as never}
                      onChange={f.onChange}
                      invalid={invalid}
                      seed={
                        draft
                          ? [
                              {
                                id: draft.route.origin.id,
                                name: draft.route.origin.name,
                                state: '',
                              },
                              {
                                id: draft.route.destination.id,
                                name: draft.route.destination.name,
                                state: '',
                              },
                            ]
                          : undefined
                      }
                    />
                  )}
                />
              </Col>
              <Col xs={24} md={12}>
                <FormField
                  name="vehicleTypeId"
                  label={t('enq.field.vehicle_type')}
                  render={(f, invalid, id) => (
                    <VehicleTypeSelect
                      id={id}
                      value={f.value}
                      onChange={(v) => f.onChange(v ?? '')}
                      onBlur={f.onBlur}
                      invalid={invalid}
                    />
                  )}
                />
              </Col>
              <Col xs={12} md={6}>
                <FormField
                  name="qtyRequired"
                  label={t('enq.field.vehicles')}
                  render={(f, invalid, id) => (
                    <InputNumber
                      id={id}
                      min={1}
                      max={500}
                      precision={0}
                      inputMode="numeric"
                      value={f.value as number | null}
                      onChange={(v) => f.onChange(v)}
                      onBlur={f.onBlur}
                      status={invalid ? 'error' : undefined}
                      style={{ width: '100%' }}
                    />
                  )}
                />
              </Col>
              <Col xs={24} md={12}>
                <FormField
                  name="loadingAt"
                  label={t('plc.field.reporting')}
                  extra={t('plc.form.reporting_help')}
                  render={(f, invalid, id) => (
                    <DateTimeInput
                      id={id}
                      value={f.value as string | undefined}
                      onChange={f.onChange}
                      invalid={invalid}
                    />
                  )}
                />
              </Col>
              <Col xs={24}>
                <CargoFields weightName="cargoWeightT" vehicleTypeName="vehicleTypeId" />
              </Col>
              <Col xs={24} md={12}>
                <FormField
                  name="loadingPoint"
                  label={t('plc.field.loading_point')}
                  render={(f, invalid, id) => (
                    <Input
                      {...f}
                      id={id}
                      value={f.value as string}
                      maxLength={200}
                      status={invalid ? 'error' : undefined}
                    />
                  )}
                />
              </Col>
              <Col xs={24} md={12}>
                <FormField
                  name="unloadingPoint"
                  label={t('plc.field.unloading_point')}
                  render={(f, invalid, id) => (
                    <Input
                      {...f}
                      id={id}
                      value={f.value as string}
                      maxLength={200}
                      status={invalid ? 'error' : undefined}
                    />
                  )}
                />
              </Col>
              <Col xs={24} md={12}>
                <FormField
                  name="priority"
                  label={t('enq.field.priority')}
                  render={(f) => (
                    <Radio.Group
                      optionType="button"
                      value={f.value}
                      onChange={(e) => f.onChange(e.target.value)}
                      options={priorityOptions}
                    />
                  )}
                />
              </Col>
            </Row>
          </Card>

          <Card size="small" title={t('plc.form.section_deadlines')} style={{ marginBottom: 16 }}>
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <FormField
                  name="quoteDeadlineAt"
                  label={t('plc.field.quote_deadline')}
                  extra={t('plc.form.quote_help')}
                  render={(f, invalid, id) => (
                    <DateTimeInput
                      id={id}
                      value={f.value as string | undefined}
                      onChange={f.onChange}
                      invalid={invalid}
                    />
                  )}
                />
              </Col>
              <Col xs={24} md={12}>
                <FormField
                  name="deadlineAt"
                  label={t('plc.field.deadline')}
                  extra={t('plc.form.deadline_help')}
                  render={(f, invalid, id) => (
                    <DateTimeInput
                      id={id}
                      value={f.value as string | undefined}
                      onChange={f.onChange}
                      invalid={invalid}
                    />
                  )}
                />
              </Col>
              {canClientRate && (
                <Col xs={24} md={12}>
                  <FormField
                    name="clientRate"
                    label={t('enq.field.client_rate')}
                    render={(f, invalid, id) => (
                      <MoneyInput
                        id={id}
                        min={1}
                        precision={0}
                        value={f.value as number | null}
                        onChange={(v) => f.onChange(v)}
                        status={invalid ? 'error' : undefined}
                      />
                    )}
                  />
                </Col>
              )}
              <Col xs={24}>
                <FormField
                  name="remarks"
                  label={t('enq.field.remarks')}
                  render={(f, invalid, id) => (
                    <Input.TextArea
                      {...f}
                      id={id}
                      value={f.value as string}
                      rows={2}
                      maxLength={2000}
                      showCount
                      status={invalid ? 'error' : undefined}
                    />
                  )}
                />
              </Col>
            </Row>
          </Card>
          <div className="sticky-actions">
            <Button type="primary" htmlType="submit" size="large" loading={submitting}>
              {t('plc.form.review')}
            </Button>
            <Button size="large" disabled={submitting} onClick={() => navigate('/placements')}>
              {t('common.button.cancel')}
            </Button>
          </div>
        </AntForm>
      </FormProvider>
    </PageContainer>
  );
}

function ReviewStep({
  draft,
  onBack,
  onDone,
}: {
  draft: Placement;
  onBack: () => void;
  onDone: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<Pending | null>(null);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<string[]>([]);

  const preview = useQuery({
    queryKey: ['placements', 'post-preview', draft.id, draft.version],
    retry: false,
    queryFn: async () =>
      (
        await api.post<RecipientPreview>(
          `/placements/${draft.id}/post`,
          { version: draft.version },
          { params: { dryRun: true } },
        )
      ).data,
  });

  const post = useIdempotentMutation<{ confirm?: string[]; duplicateReason?: string }, Placement>({
    mutationFn: async (extra, config) =>
      (
        await api.post<Placement>(
          `/placements/${draft.id}/post`,
          { version: draft.version, removeRecipientKeys: [...removed], ...extra },
          ifMatch(draft.version, config),
        )
      ).data,
    invalidate: [demandKeys.placements as unknown as string[]],
  });

  const send = async (extra: { confirm?: string[]; duplicateReason?: string } = {}) => {
    setErrors([]);
    try {
      const saved = await post.mutateAsync(extra);
      notify.success(t('plc.review.posted', { number: saved.number }));
      onDone(saved.id);
    } catch (e) {
      const err = toAppError(e);
      if (err.code === 'CONFIRMATION_REQUIRED') {
        setReason('');
        setPending({
          warnings: Array.isArray(err.params['warnings'])
            ? (err.params['warnings'] as string[])
            : [],
          duplicates: Array.isArray(err.params['duplicates'])
            ? (err.params['duplicates'] as string[])
            : [],
        });
        return;
      }
      setErrors(applyDemandErrors(null, e).messages);
    }
  };

  const needsDup = !!pending?.warnings.includes('DUPLICATE');
  const sending = (preview.data?.recipients.length ?? 0) - removed.size;

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <Card size="small">
        <Descriptions
          size="small"
          column={{ xs: 1, md: 2 }}
          items={[
            { key: 'c', label: t('enq.field.client'), children: draft.client.name },
            {
              key: 'r',
              label: t('enq.field.route'),
              children: `${draft.route.origin.name} → ${draft.route.destination.name}`,
            },
            {
              key: 'v',
              label: t('enq.field.vehicle_type'),
              children: `${draft.vehicleType.name} × ${draft.qtyRequired}`,
            },
            {
              key: 'cg',
              label: t('enq.cargo.title'),
              children: <CargoTag value={draft} showSize />,
            },
            {
              key: 'l',
              label: t('plc.field.reporting'),
              children: formatDateTime(draft.loadingAt),
            },
          ]}
        />
        <Button
          icon={<ArrowLeftOutlined />}
          size="small"
          style={{ marginTop: 8 }}
          onClick={onBack}
          disabled={post.isPending}
        >
          {t('plc.review.edit')}
        </Button>
      </Card>
      {errors.length > 0 && <Alert type="error" showIcon role="alert" message={errors.join(' ')} />}
      {preview.isPending && <PageSkeleton variant="list" rows={4} />}
      {preview.isError && (
        <ErrorState
          error={preview.error}
          onRetry={() => void preview.refetch()}
          retrying={preview.isFetching}
        />
      )}
      {preview.data && (
        <RecipientReview
          preview={preview.data}
          removed={removed}
          disabled={post.isPending}
          onToggle={(key) =>
            setRemoved((s) => {
              const n = new Set(s);
              if (n.has(key)) n.delete(key);
              else n.add(key);
              return n;
            })
          }
        />
      )}
      <div className="sticky-actions">
        <Button
          type="primary"
          size="large"
          icon={<SendOutlined />}
          loading={post.isPending}
          disabled={!preview.data || sending < 1}
          onClick={() => void send()}
        >
          {t('plc.review.send')}
        </Button>
        <Link to={`/placements/${draft.id}`}>
          <Button size="large" disabled={post.isPending}>
            {t('plc.review.later')}
          </Button>
        </Link>
      </div>
      <Modal
        open={!!pending}
        title={t('enq.confirm.title')}
        onCancel={() => setPending(null)}
        okText={t('enq.confirm.post_anyway')}
        cancelText={t('enq.confirm.go_back')}
        okButtonProps={{ disabled: needsDup && reason.trim().length < 3 }}
        onOk={async () => {
          const warnings = pending?.warnings ?? [];
          setPending(null);
          await send({ confirm: warnings, duplicateReason: needsDup ? reason.trim() : undefined });
        }}
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          {pending?.warnings.map((w) => (
            <Alert
              key={w}
              type="warning"
              showIcon
              message={t(`enq.warning.${w}`, { defaultValue: w })}
            />
          ))}
          {needsDup && (
            <>
              {pending && pending.duplicates.length > 0 && (
                <Typography.Text>
                  {t('enq.confirm.similar', { numbers: pending.duplicates.join(', ') })}
                </Typography.Text>
              )}
              <label htmlFor="dup-reason-plc">{t('enq.confirm.reason_label')}</label>
              <Input.TextArea
                id="dup-reason-plc"
                rows={2}
                maxLength={300}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </>
          )}
        </Space>
      </Modal>
    </Space>
  );
}
