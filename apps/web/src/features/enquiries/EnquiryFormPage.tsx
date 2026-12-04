import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Col,
  Form as AntForm,
  Input,
  InputNumber,
  Radio,
  Row,
  Select,
  Space,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import { useEffect, useRef, useState } from 'react';
import { FormProvider, useFieldArray, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { FormField, useZodForm } from '@/components/Form';
import { QueryState } from '@/components/QueryState';
import { UnitInputNumber } from '@/components/UnitInputNumber';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { useAuthStore } from '@/stores/authStore';
import {
  DURATIONS,
  ENQUIRY_TYPES,
  PRIORITIES,
  demandKeys,
  ifMatch,
  useDuplicateCheck,
  useEnquiry,
  useVehicleTypes,
  type Enquiry,
  type EnquiryType,
} from './api';
import { emailKeys } from '@/features/email/api';
import { DateInput, DateTimeInput } from './fields';
import { applyDemandErrors } from './formErrors';
import { ClientSelect, RoutePicker, VehicleTypeSelect } from './pickers';
import {
  MAX_LINES,
  defaultsFor,
  emptyLine,
  enquirySchema,
  monthsOf,
  toEnquiryBody,
  type EnquiryFormValues,
} from './schemas';
import { AttachmentUploader, isUploading, newFileIds, type AttachItem } from './AttachmentUploader';
import { EnquiryStatus } from './shared';
import { readPrefillState, resolvePrefill, type EmailPrefillState } from './prefill';
import { formatMobile } from '@/lib/phone';

const UNMATCHED_LABEL = {
  client: 'enq.field.client',
  route: 'enq.field.route',
  vehicle_type: 'enq.field.vehicle_type',
  qty: 'enq.field.vehicles',
} as const;

const isImmediate = (t: EnquiryType) => t === 'SINGLE' || t === 'MULTIPLE';

export function toFormValues(e: Enquiry, canClientRate: boolean): EnquiryFormValues {
  return {
    type: e.type,
    priority: e.priority,
    duration: e.duration,
    clientId: e.clientId,
    clientContactId: e.clientContact?.id,
    lines: e.enquiryLines.map((l) => ({
      route: {
        originId: l.route.origin.id,
        destinationId: l.route.destination.id,
        routeId: l.routeId,
      },
      vehicleTypeId: l.vehicleTypeId,
      qty: l.qty,
      loadingAt: l.loadingAt ?? undefined,
      material: l.material ?? '',
      weightT: l.weightT == null ? null : Number(l.weightT),
      targetRupees: canClientRate && l.targetRatePaise ? l.targetRatePaise / 100 : null,
    })),
    contract:
      e.type === 'CONTRACT'
        ? {
            months: e.contractMonths,
            monthlyQty: e.contractMonthlyQty,
            startOn: e.contractStartOn?.slice(0, 10),
          }
        : undefined,
    quoteDeadlineAt: e.quoteDeadlineAt ?? undefined,
    remarks: e.remarks ?? '',
    internalRemarks: e.internalRemarks ?? '',
  };
}

/** W-ENQ-02..04: new enquiry (single, multiple, RFQ, contractual) or edit of a draft. */
export default function EnquiryFormPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const fromEmail = id ? null : readPrefillState(location.state);
  const [sp] = useSearchParams();
  const { t } = useTranslation();
  const query = useEnquiry(id);
  const typeParam = sp.get('type');
  const initialType: EnquiryType = (ENQUIRY_TYPES as readonly string[]).includes(typeParam ?? '')
    ? (typeParam as EnquiryType)
    : (fromEmail?.prefill.type ?? 'SINGLE');
  const title = t(id ? 'enq.form.edit_title' : 'enq.form.title');

  if (!id) {
    return (
      <PageContainer title={title}>
        <EnquiryForm initialType={initialType} fromEmail={fromEmail ?? undefined} />
      </PageContainer>
    );
  }
  return (
    <PageContainer title={title}>
      <QueryState query={query} skeleton={{ variant: 'detail' }}>
        {(e) =>
          e.status === 'DRAFT' || e.status === 'SCHEDULED' ? (
            <EnquiryForm initialType={e.type} enquiry={e} />
          ) : (
            <Alert showIcon type="warning" message={t('enq.form.not_editable')} />
          )
        }
      </QueryState>
    </PageContainer>
  );
}

export function EnquiryForm({
  initialType,
  enquiry,
  fromEmail,
}: {
  initialType: EnquiryType;
  enquiry?: Enquiry;
  /** Suggestions from the email thread; saving then links the enquiry to that thread. */
  fromEmail?: EmailPrefillState;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canClientRate = useAuthStore((s) => !!s.me?.fieldGroups?.includes('client_rate'));
  const canPost = usePermission('enquiries.post');
  const form = useZodForm(
    enquirySchema,
    enquiry ? toFormValues(enquiry, canClientRate) : defaultsFor(initialType),
  );
  const { control, setValue, formState } = form;
  const lines = useFieldArray({ control, name: 'lines' });
  const type = useWatch({ control, name: 'type' });
  const duration = useWatch({ control, name: 'duration' });
  const clientId = useWatch({ control, name: 'clientId' });
  const firstLine = useWatch({ control, name: 'lines.0' });
  const [alertMessages, setAlertMessages] = useState<string[]>([]);
  const [attachItems, setAttachItems] = useState<AttachItem[]>(() =>
    (enquiry?.attachments ?? []).map((a) => ({
      uid: a.id,
      id: a.id,
      name: a.fileName,
      size: a.sizeBytes,
      status: 'done' as const,
      existing: true,
    })),
  );
  const [prefillNote, setPrefillNote] = useState<string[] | null>(null);
  const [prefillClient, setPrefillClient] = useState<{ id: string; name: string } | null>(null);
  const vehicleTypes = useVehicleTypes();
  const prefillDone = useRef(false);

  // email prefill: applied once, as editable suggestions; never overwrites what the user already typed
  useEffect(() => {
    if (!fromEmail || enquiry || prefillDone.current || !vehicleTypes.data) return;
    prefillDone.current = true;
    void resolvePrefill(fromEmail, vehicleTypes.data).then((r) => {
      const touched = form.formState.dirtyFields;
      (Object.keys(r.values) as (keyof EnquiryFormValues)[]).forEach((k) => {
        if (touched[k]) return;
        setValue(k, r.values[k] as never, { shouldDirty: false });
      });
      if (r.client) setPrefillClient(r.client);
      setPrefillNote(r.unmatched.map((u) => t(UNMATCHED_LABEL[u])));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromEmail, enquiry, vehicleTypes.data]);
  const next = useRef<'review' | 'draft'>('review');

  // keep type-dependent defaults in step when the type changes
  const prevType = useRef(type);
  useEffect(() => {
    if (prevType.current === type) return;
    prevType.current = type;
    if (isImmediate(type)) {
      setValue('duration', 'IMMEDIATE');
      if (lines.fields.length === 0) lines.append(emptyLine());
      if (type === 'SINGLE' && lines.fields.length > 1) lines.replace([form.getValues('lines.0')]);
    } else if (type === 'CONTRACT') {
      if (duration === 'IMMEDIATE') setValue('duration', 'M12');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  const dup = useDuplicateCheck({
    clientId: clientId || undefined,
    routeId: firstLine?.route?.routeId || undefined,
    vehicleTypeId: firstLine?.vehicleTypeId || undefined,
    date: firstLine?.loadingAt ? dayjs(firstLine.loadingAt).toISOString() : undefined,
  });

  const contacts = useQuery({
    queryKey: ['masters', 'clients', clientId, 'contacts'],
    enabled: !!clientId,
    queryFn: async () =>
      (
        await api.get<{ id: string; name: string; mobile: string | null }[]>(
          `/clients/${clientId}/contacts`,
        )
      ).data,
  });

  const save = useIdempotentMutation<Record<string, unknown>, Enquiry>({
    mutationFn: async (body, config) =>
      fromEmail && !enquiry
        ? // the documented path: creates the enquiry and links the thread in one idempotent call
          (
            await api.post<Enquiry>(
              `/email/threads/${fromEmail.emailThreadId}/create-enquiry`,
              body,
              config,
            )
          ).data
        : enquiry
          ? (
              await api.patch<Enquiry>(
                `/enquiries/${enquiry.id}`,
                { ...body, version: enquiry.version },
                ifMatch(enquiry.version, config),
              )
            ).data
          : (await api.post<Enquiry>('/enquiries', body, config)).data,
    invalidate: [
      demandKeys.enquiries as unknown as string[],
      ...(fromEmail ? [emailKeys.all as unknown as string[]] : []),
    ],
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setAlertMessages([]);
    if (isUploading(attachItems)) {
      setAlertMessages([t('enq.attach.wait')]);
      return;
    }
    try {
      // PATCH cannot change the client; send it only on create
      const body = toEnquiryBody(values, canClientRate) as Record<string, unknown>;
      const fileIds = newFileIds(attachItems);
      if (fileIds.length && (values.type === 'RFQ' || values.type === 'CONTRACT'))
        body['attachmentFileIds'] = fileIds;
      if (enquiry) delete body['clientId'];
      const saved = await save.mutateAsync(body);
      notify.success(t(enquiry ? 'enq.form.saved' : 'enq.form.created', { number: saved.number }));
      navigate(
        next.current === 'review' && canPost
          ? `/enquiries/${saved.id}/post`
          : `/enquiries/${saved.id}`,
        {
          replace: true,
        },
      );
    } catch (e) {
      setAlertMessages(applyDemandErrors(form, e).messages);
    }
  });

  const submitting = formState.isSubmitting || save.isPending;
  const showLoading = isImmediate(type);

  return (
    <FormProvider {...form}>
      <AntForm
        layout="vertical"
        requiredMark={false}
        disabled={submitting}
        noValidate
        onSubmitCapture={(e) => {
          e.preventDefault();
          if (submitting) return;
          next.current = 'review';
          void onSubmit(e);
        }}
      >
        {fromEmail && !enquiry && (
          <Alert
            type="info"
            showIcon
            role="status"
            data-testid="prefill-hint"
            style={{ marginBottom: 16 }}
            message={t('enq.form.prefilled_email')}
            description={
              prefillNote && prefillNote.length > 0
                ? t('enq.form.prefilled_unmatched', { fields: prefillNote.join(', ') })
                : undefined
            }
          />
        )}
        {alertMessages.length > 0 && (
          <Alert
            type="error"
            showIcon
            role="alert"
            style={{ marginBottom: 16 }}
            message={t('enq.form.server_errors')}
            description={
              <ul style={{ margin: 0, paddingInlineStart: 18 }}>
                {alertMessages.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            }
          />
        )}

        <FormField
          name="type"
          label={t('enq.form.what_kind')}
          render={(field) => (
            <Radio.Group
              value={field.value}
              onChange={(e) => field.onChange(e.target.value)}
              className="type-chooser"
              aria-label={t('enq.form.what_kind')}
            >
              {ENQUIRY_TYPES.map((v) => (
                <Radio.Button key={v} value={v} className="type-chooser__item">
                  <Typography.Text strong>{t(`enq.type.${v}`)}</Typography.Text>
                  <br />
                  <Typography.Text type="secondary" className="type-chooser__hint">
                    {t(`enq.type_hint.${v}`)}
                  </Typography.Text>
                </Radio.Button>
              ))}
            </Radio.Group>
          )}
        />
        {(type === 'RFQ' || type === 'CONTRACT') && (
          <Alert
            showIcon
            type="info"
            style={{ marginBottom: 16 }}
            message={t('enq.form.no_brokers')}
          />
        )}

        <Card size="small" title={t('enq.form.section_customer')} style={{ marginBottom: 16 }}>
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <FormField
                name="clientId"
                label={t('enq.field.client')}
                render={(field, invalid, id) => (
                  <ClientSelect
                    id={id}
                    value={field.value}
                    onChange={(v) => {
                      field.onChange(v ?? '');
                      setValue('clientContactId', undefined);
                    }}
                    onBlur={field.onBlur}
                    invalid={invalid}
                    disabled={!!enquiry}
                    seed={enquiry ? enquiry.client : prefillClient}
                  />
                )}
              />
            </Col>
            <Col xs={24} md={12}>
              <FormField
                name="clientContactId"
                label={t('enq.field.contact')}
                render={(field, _i, id) => (
                  <Select
                    id={id}
                    allowClear
                    value={field.value || undefined}
                    onChange={(v) => field.onChange(v)}
                    options={(contacts.data ?? []).map((c) => ({
                      value: c.id,
                      label: c.mobile ? `${c.name} (${formatMobile(c.mobile)})` : c.name,
                    }))}
                    disabled={!clientId}
                    loading={contacts.isFetching}
                    placeholder={t('enq.pick.contact')}
                  />
                )}
              />
            </Col>
            <Col xs={24} md={12}>
              <FormField
                name="priority"
                label={t('enq.field.priority')}
                render={(field) => (
                  <Radio.Group
                    optionType="button"
                    value={field.value}
                    onChange={(e) => field.onChange(e.target.value)}
                    options={PRIORITIES.map((p) => ({ value: p, label: t(`enq.priority.${p}`) }))}
                  />
                )}
              />
            </Col>
          </Row>
        </Card>

        <Card
          size="small"
          title={t(
            type === 'CONTRACT' || type === 'RFQ'
              ? 'enq.form.section_lanes_optional'
              : 'enq.form.section_lanes',
          )}
          style={{ marginBottom: 16 }}
        >
          {lines.fields.map((f, i) => (
            <LineEditor
              key={f.id}
              index={i}
              showLoading={showLoading}
              canClientRate={canClientRate}
              onRemove={
                lines.fields.length > (isImmediate(type) ? 1 : 0)
                  ? () => lines.remove(i)
                  : undefined
              }
              enquiry={enquiry}
            />
          ))}
          {typeof formState.errors.lines?.message === 'string' && (
            <Typography.Text type="danger" role="alert">
              {t(formState.errors.lines.message)}
            </Typography.Text>
          )}
          {dup.data && dup.data.length > 0 && (
            <Alert
              type="warning"
              showIcon
              style={{ margin: '8px 0' }}
              message={t('enq.duplicate.title')}
              description={
                <Space direction="vertical" size={2}>
                  {t('enq.duplicate.body')}
                  {dup.data.map((d) => (
                    <Link key={d.id} to={`/enquiries/${d.id}`} target="_blank" rel="noreferrer">
                      {d.number} ·{' '}
                      <EnquiryStatus
                        e={{
                          status: d.status,
                          flags: { rateNotUpdated: false, rateSentLate: false },
                        }}
                      />
                    </Link>
                  ))}
                </Space>
              }
            />
          )}
          {type !== 'SINGLE' && lines.fields.length < MAX_LINES && (
            <Button
              icon={<PlusOutlined />}
              onClick={() => lines.append(emptyLine())}
              block
              style={{ marginTop: 8 }}
            >
              {t(isImmediate(type) ? 'enq.form.add_line' : 'enq.form.add_lane')}
            </Button>
          )}
          {type === 'MULTIPLE' && lines.fields.length >= MAX_LINES && (
            <Alert showIcon type="info" message={t('enq.form.use_rfq')} style={{ marginTop: 8 }} />
          )}
        </Card>

        {type === 'CONTRACT' && (
          <Card size="small" title={t('enq.form.section_contract')} style={{ marginBottom: 16 }}>
            <Row gutter={16}>
              <Col xs={24} md={8}>
                <FormField
                  name="duration"
                  label={t('enq.field.duration')}
                  render={(field) => (
                    <Select
                      value={field.value}
                      onChange={(v) => {
                        field.onChange(v);
                        const m = monthsOf(v);
                        if (m) setValue('contract.months', m);
                      }}
                      options={DURATIONS.filter((d) => d !== 'IMMEDIATE').map((d) => ({
                        value: d,
                        label: t(`enq.duration.${d}`),
                      }))}
                    />
                  )}
                />
              </Col>
              {duration === 'CUSTOM' && (
                <Col xs={24} md={8}>
                  <FormField
                    name="contract.months"
                    label={t('enq.field.months')}
                    render={(field, invalid, id) => (
                      <UnitInputNumber
                        id={id}
                        min={1}
                        max={60}
                        precision={0}
                        value={field.value as number | null}
                        onChange={(v) => field.onChange(v)}
                        status={invalid ? 'error' : undefined}
                        unit={t('enq.unit.months')}
                      />
                    )}
                  />
                </Col>
              )}
              <Col xs={24} md={8}>
                <FormField
                  name="contract.monthlyQty"
                  label={t('enq.field.monthly_qty')}
                  render={(field, invalid, id) => (
                    <UnitInputNumber
                      id={id}
                      min={1}
                      max={500}
                      precision={0}
                      value={field.value as number | null}
                      onChange={(v) => field.onChange(v)}
                      status={invalid ? 'error' : undefined}
                      unit={t('enq.unit.vehicles_month')}
                    />
                  )}
                />
              </Col>
              <Col xs={24} md={8}>
                <FormField
                  name="contract.startOn"
                  label={t('enq.field.start_on')}
                  render={(field, invalid, id) => (
                    <DateInput
                      id={id}
                      value={field.value as string | undefined}
                      onChange={field.onChange}
                      invalid={invalid}
                    />
                  )}
                />
              </Col>
            </Row>
          </Card>
        )}

        {type === 'RFQ' && (
          <Card size="small" title={t('enq.form.section_rfq')} style={{ marginBottom: 16 }}>
            <Row gutter={16}>
              <Col xs={24} md={8}>
                <FormField
                  name="duration"
                  label={t('enq.field.duration')}
                  render={(field) => (
                    <Select
                      value={field.value}
                      onChange={field.onChange}
                      options={DURATIONS.map((d) => ({ value: d, label: t(`enq.duration.${d}`) }))}
                    />
                  )}
                />
              </Col>
            </Row>
          </Card>
        )}

        {(type === 'RFQ' || type === 'CONTRACT') && (
          <Card
            size="small"
            title={t('enq.attach.title')}
            style={{ marginBottom: 16 }}
            data-testid="attach-card"
          >
            <Space direction="vertical" style={{ width: '100%' }}>
              <Alert showIcon type="info" message={t('enq.form.attach_note')} />
              <AttachmentUploader
                items={attachItems}
                onChange={(u) => setAttachItems(u)}
                required={!fromEmail}
                enquiryId={enquiry?.id}
                disabled={submitting}
              />
            </Space>
          </Card>
        )}

        <Card size="small" title={t('enq.form.section_notes')} style={{ marginBottom: 16 }}>
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <FormField
                name="quoteDeadlineAt"
                label={t('enq.field.quote_deadline')}
                extra={t('enq.form.deadline_help')}
                render={(field, invalid, id) => (
                  <DateTimeInput
                    id={id}
                    value={field.value}
                    onChange={field.onChange}
                    invalid={invalid}
                  />
                )}
              />
            </Col>
            <Col xs={24}>
              <FormField
                name="remarks"
                label={t(
                  type === 'RFQ' || type === 'CONTRACT' ? 'enq.field.summary' : 'enq.field.remarks',
                )}
                render={(field, invalid, id) => (
                  <Input.TextArea
                    {...field}
                    id={id}
                    rows={3}
                    maxLength={2000}
                    showCount
                    status={invalid ? 'error' : undefined}
                  />
                )}
              />
            </Col>
            <Col xs={24}>
              <FormField
                name="internalRemarks"
                label={t('enq.field.internal_remarks')}
                extra={t('enq.form.internal_help')}
                render={(field, invalid, id) => (
                  <Input.TextArea
                    {...field}
                    id={id}
                    rows={2}
                    maxLength={1000}
                    showCount
                    status={invalid ? 'error' : undefined}
                  />
                )}
              />
            </Col>
          </Row>
        </Card>

        <div className="sticky-actions">
          <Button type="primary" htmlType="submit" loading={submitting} size="large">
            {t(canPost ? 'enq.form.save_review' : 'enq.form.save_draft')}
          </Button>
          {canPost && (
            <Button
              size="large"
              disabled={submitting}
              onClick={() => {
                next.current = 'draft';
                void onSubmit();
              }}
            >
              {t('enq.form.save_draft')}
            </Button>
          )}
          <Button
            size="large"
            disabled={submitting}
            onClick={() => navigate(enquiry ? `/enquiries/${enquiry.id}` : '/enquiries')}
          >
            {t('common.button.cancel')}
          </Button>
        </div>
      </AntForm>
    </FormProvider>
  );
}

function LineEditor({
  index,
  showLoading,
  canClientRate,
  onRemove,
  enquiry,
}: {
  index: number;
  showLoading: boolean;
  canClientRate: boolean;
  onRemove?: () => void;
  enquiry?: Enquiry;
}) {
  const { t } = useTranslation();
  const line = enquiry?.enquiryLines[index];
  const seed = line
    ? [
        { id: line.route.origin.id, name: line.route.origin.name, state: '' },
        { id: line.route.destination.id, name: line.route.destination.name, state: '' },
      ]
    : undefined;
  const n = `lines.${index}` as const;
  return (
    <Card
      size="small"
      type="inner"
      style={{ marginBottom: 12 }}
      title={t('enq.form.line_n', { n: index + 1 })}
      extra={
        onRemove && (
          <Button
            type="text"
            danger
            icon={<DeleteOutlined />}
            onClick={onRemove}
            aria-label={t('enq.form.remove_line', { n: index + 1 })}
          >
            {t('enq.form.remove')}
          </Button>
        )
      }
    >
      <FormField
        name={`${n}.route`}
        label={t('enq.field.route')}
        render={(field, invalid) => (
          <RoutePicker
            value={field.value as never}
            onChange={field.onChange}
            invalid={invalid}
            seed={seed}
          />
        )}
      />
      <Row gutter={16}>
        <Col xs={24} md={12}>
          <FormField
            name={`${n}.vehicleTypeId`}
            label={t('enq.field.vehicle_type')}
            render={(field, invalid, id) => (
              <VehicleTypeSelect
                id={id}
                value={field.value as string | undefined}
                onChange={field.onChange}
                onBlur={field.onBlur}
                invalid={invalid}
              />
            )}
          />
        </Col>
        <Col xs={12} md={6}>
          <FormField
            name={`${n}.qty`}
            label={t('enq.field.vehicles')}
            render={(field, invalid, id) => (
              <InputNumber
                id={id}
                min={1}
                max={99}
                precision={0}
                inputMode="numeric"
                value={field.value as number | null}
                onChange={(v) => field.onChange(v)}
                onBlur={field.onBlur}
                status={invalid ? 'error' : undefined}
                style={{ width: '100%' }}
              />
            )}
          />
        </Col>
        {showLoading && (
          <Col xs={24} md={12}>
            <FormField
              name={`${n}.loadingAt`}
              label={t('enq.field.loading_at')}
              render={(field, invalid, id) => (
                <DateTimeInput
                  id={id}
                  value={field.value as string | undefined}
                  onChange={field.onChange}
                  invalid={invalid}
                />
              )}
            />
          </Col>
        )}
        <Col xs={24} md={12}>
          <FormField
            name={`${n}.material`}
            label={t('enq.field.material')}
            render={(field, invalid, id) => (
              <Input
                id={id}
                value={(field.value as string | undefined) ?? ''}
                onChange={field.onChange}
                onBlur={field.onBlur}
                maxLength={100}
                status={invalid ? 'error' : undefined}
              />
            )}
          />
        </Col>
        <Col xs={12} md={6}>
          <FormField
            name={`${n}.weightT`}
            label={t('enq.field.weight')}
            render={(field, invalid, id) => (
              <UnitInputNumber
                id={id}
                min={0.1}
                max={60}
                step={0.5}
                precision={1}
                inputMode="decimal"
                value={field.value as number | null}
                onChange={(v) => field.onChange(v)}
                status={invalid ? 'error' : undefined}
                unit={t('enq.unit.tonne')}
              />
            )}
          />
        </Col>
        {canClientRate && (
          <Col xs={12} md={6}>
            <FormField
              name={`${n}.targetRupees`}
              label={t('enq.field.target_rate')}
              render={(field, invalid, id) => (
                <UnitInputNumber
                  id={id}
                  min={1}
                  precision={0}
                  inputMode="numeric"
                  value={field.value as number | null}
                  onChange={(v) => field.onChange(v)}
                  status={invalid ? 'error' : undefined}
                  unit={t('enq.unit.rupees')}
                />
              )}
            />
          </Col>
        )}
      </Row>
    </Card>
  );
}
