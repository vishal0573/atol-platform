import { PlusOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Col,
  Form as AntForm,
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
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { FormField, useZodForm } from '@/components/Form';
import { QueryState } from '@/components/QueryState';
import { useOptions } from '@/hooks/useOptions';
import { usePermission } from '@/hooks/usePermission';
import { useAuthStore } from '@/stores/authStore';
import {
  ENQUIRY_TYPES,
  useDuplicateCheck,
  useEnquiry,
  useVehicleTypes,
  type Enquiry,
  type EnquiryType,
} from './api';
import { applyDemandErrors } from './formErrors';
import { ClientSelect } from './pickers';
import {
  MAX_LINES,
  defaultsFor,
  emptyLine,
  enquirySchema,
  toEnquiryBody,
  type EnquiryFormValues,
} from './schemas';
import { AttachmentUploader, isUploading, newFileIds, type AttachItem } from './AttachmentUploader';
import { ContractCard, NotesCard, RfqCard } from './EnquiryFormCards';
import { DuplicateAlert } from './DuplicateAlert';
import { useEnquirySave } from './useEnquirySave';
import { toFormValues } from './enquiryFormValues';
import { LineEditor } from './EnquiryLineEditor';
import { readPrefillState, resolvePrefill, type EmailPrefillState } from './prefill';
import { formatMobile } from '@/lib/phone';

const UNMATCHED_LABEL = {
  client: 'enq.field.client',
  route: 'enq.field.route',
  vehicle_type: 'enq.field.vehicle_type',
  qty: 'enq.field.vehicles',
} as const;

const isImmediate = (t: EnquiryType) => t === 'SINGLE' || t === 'MULTIPLE';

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
  const typeOptions = useOptions('ENQUIRY_TYPE');
  const priorityOptions = useOptions('PRIORITY');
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

  const save = useEnquirySave(enquiry, fromEmail);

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
              {typeOptions.map(({ value: v, label }) => (
                <Radio.Button key={v} value={v} className="type-chooser__item">
                  <Typography.Text strong>{label}</Typography.Text>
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
                    options={priorityOptions}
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
          <DuplicateAlert matches={dup.data} />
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

        {type === 'CONTRACT' && <ContractCard duration={duration} />}
        {type === 'RFQ' && <RfqCard />}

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

        <NotesCard type={type} />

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

export { toFormValues };
