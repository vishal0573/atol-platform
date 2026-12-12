import { UnitInputNumber } from '@/components/UnitInputNumber';
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Descriptions,
  Empty,
  Input,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  LADDER_CHANNELS,
  LADDER_CRITICAL_LEVEL,
  LADDER_MAX_PROFILES,
  LADDER_OFFSET_RANGE,
  LADDER_PRIORITIES,
  LADDER_TIME_BASES,
  validateLadder,
  type LadderConfig,
  type LadderIssue,
  type LadderProfile,
  type LadderStep,
} from '@atol/shared';
import { api } from '@/api/axios';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { QueryState } from '@/components/QueryState';
import { ChangeNotice, OrgChangeHost, useSubmitLabel } from '@/features/org/orgWrite';
import { useBranchChain, useLadder, useLadderSave, type LadderView } from './ladderApi';
import { issueMessage, profileLabelParts, serverIssues } from './ladderEdit';

interface BranchOption {
  id: string;
  name: string;
  code?: string;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Escalation ladder editor (M16 US-M16-05): offsets, recipient levels and channels per vertical and priority. */
export function LadderPanel() {
  const query = useLadder();
  return (
    <QueryState query={query} skeleton={{ variant: 'detail' }}>
      {(view) => <LadderEditor key={view.config.version} view={view} />}
    </QueryState>
  );
}

function LadderEditor({ view }: { view: LadderView }) {
  const { t } = useTranslation();
  const save = useLadderSave();
  const [draft, setDraft] = useState<LadderConfig>(() => clone(view.config));
  const [active, setActive] = useState(0);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [serverErrors, setServerErrors] = useState<LadderIssue[]>([]);
  const [conflict, setConflict] = useState(false);
  const [sent, setSent] = useState(false);
  const saveLabel = useSubmitLabel(t('settings.ladder.save'), 'config.manage');
  const [showErrors, setShowErrors] = useState(false);
  const [branchId, setBranchId] = useState<string>();

  const issues = useMemo(() => validateLadder(draft), [draft]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(view.config);
  const profile = draft.profiles[active] ?? (draft.profiles[0] as LadderProfile);
  const allIssues = [...issues, ...serverErrors];
  const issueAt = (path: string) => allIssues.filter((i) => i.path === path);

  useEffect(() => setServerErrors([]), [draft]);

  const levelName = (rank: number) =>
    view.levels.find((l) => l.rank === rank)?.name ?? t('settings.ladder.rank', { rank });
  const verticalName = (code: string | null) =>
    view.verticals.find((v) => v.code === code)?.name ?? code ?? '';

  const edit = (fn: (p: LadderProfile) => void) =>
    setDraft((d) => {
      const n = clone(d);
      fn(n.profiles[active] as LadderProfile);
      return n;
    });
  const editStep = (level: number, fn: (s: LadderStep) => void) =>
    edit((p) => {
      const s = p.steps.find((x) => x.level === level);
      if (s) fn(s);
    });

  const profileOptions = draft.profiles.map((p, i) => {
    const parts = profileLabelParts(p);
    return {
      value: i,
      label: [
        parts.vertical ? verticalName(parts.vertical) : t('settings.ladder.all_verticals'),
        parts.priority
          ? t(`settings.ladder.priority.${parts.priority}`)
          : t('settings.ladder.all_priorities'),
      ].join(' / '),
    };
  });

  const submit = async () => {
    setShowErrors(true);
    if (issues.length || saving) return;
    setSaving(true);
    setConflict(false);
    try {
      setSent(false);
      const res = await save(draft, view.config.version, reason.trim());
      if (res === 'CANCELLED') return;
      if (res === 'SENT') {
        // MD / Director: the ladder in force does not change until it is approved
        setSent(true);
        setDraft(clone(view.config));
        setShowErrors(false);
      } else notify.success(t('settings.ladder.saved'));
      setReason('');
    } catch (e) {
      const err = toAppError(e);
      if (err.status === 409) setConflict(true);
      else if (err.status === 422 && err.fieldErrors.length)
        setServerErrors(serverIssues(err.fieldErrors));
      else throw e;
    } finally {
      setSaving(false);
    }
  };

  const errorsFor = (path: string) =>
    showErrors || serverErrors.length
      ? issueAt(path).map((i) => (
          <Typography.Text key={i.code} type="danger" role="alert" style={{ display: 'block' }}>
            {issueMessage(t, i)}
          </Typography.Text>
        ))
      : null;

  const rows = profile.steps.map((s) => ({ ...s, key: s.level }));

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <ChangeNotice code="config.manage" />
      {sent && (
        <Alert type="info" showIcon role="status" message={t('approvals.change.sent_notice')} />
      )}
      <Alert
        type="info"
        showIcon
        message={t('settings.ladder.version_rule', { count: view.inFlightTasks })}
        description={t('settings.ladder.version_rule_hint')}
      />
      {view.source === 'DEFAULT' && (
        <Alert type="info" showIcon message={t('settings.ladder.is_default')} />
      )}
      {conflict && (
        <Alert
          type="warning"
          showIcon
          message={t('settings.ladder.conflict')}
          action={
            <Button onClick={() => window.location.reload()}>{t('settings.ladder.reload')}</Button>
          }
        />
      )}
      <Card size="small" title={t('settings.ladder.title')}>
        <Space wrap style={{ marginBottom: 12 }}>
          <Select
            style={{ minWidth: 260 }}
            aria-label={t('settings.ladder.profile')}
            value={active}
            options={profileOptions}
            onChange={setActive}
          />
          <Select
            aria-label={t('settings.ladder.time_basis')}
            style={{ minWidth: 260 }}
            value={draft.timeBasis}
            onChange={(v) => setDraft((d) => ({ ...d, timeBasis: v }))}
            options={LADDER_TIME_BASES.map((b) => ({
              value: b,
              label: t(`settings.ladder.basis.${b}`),
            }))}
          />
          <AddProfile
            verticals={view.verticals}
            disabled={draft.profiles.length >= LADDER_MAX_PROFILES}
            onAdd={(vertical, priority) =>
              setDraft((d) => {
                const n = clone(d);
                n.profiles.push({ vertical, priority, steps: clone(profile.steps) });
                setActive(n.profiles.length - 1);
                return n;
              })
            }
          />
          {profile.vertical !== null || profile.priority !== null ? (
            <Button
              danger
              icon={<DeleteOutlined />}
              onClick={() => {
                setDraft((d) => ({ ...d, profiles: d.profiles.filter((_, i) => i !== active) }));
                setActive(0);
              }}
            >
              {t('settings.ladder.remove_profile')}
            </Button>
          ) : null}
        </Space>
        {errorsFor('profiles')}
        {errorsFor(`profiles.${active}.priority`)}
        {errorsFor(`profiles.${active}.steps`)}
        <Typography.Paragraph type="secondary">
          {draft.timeBasis === 'WORKING'
            ? t('settings.ladder.offsets_working')
            : draft.timeBasis === 'WALL'
              ? t('settings.ladder.offsets_wall')
              : t('settings.ladder.offsets_auto')}
        </Typography.Paragraph>
        <Table
          size="small"
          pagination={false}
          dataSource={rows}
          scroll={{ x: 720 }}
          columns={[
            {
              title: t('settings.ladder.col.step'),
              dataIndex: 'level',
              width: 190,
              render: (level: number) => (
                <Space direction="vertical" size={0}>
                  <strong>{t(`settings.ladder.level.${level}`)}</strong>
                  <Typography.Text type="secondary">
                    {t(`settings.ladder.level_hint.${level}`)}
                  </Typography.Text>
                </Space>
              ),
            },
            {
              title: t('settings.ladder.col.offset'),
              dataIndex: 'offsetMin',
              width: 170,
              render: (_: unknown, s) =>
                s.level === LADDER_CRITICAL_LEVEL ? (
                  <Tag>{t('settings.ladder.at_deadline')}</Tag>
                ) : (
                  <>
                    <UnitInputNumber
                      min={LADDER_OFFSET_RANGE.min}
                      max={LADDER_OFFSET_RANGE.max}
                      precision={0}
                      value={s.offsetMin}
                      unit={t('settings.ladder.min')}
                      aria-label={t('settings.ladder.offset_for', {
                        level: t(`settings.ladder.level.${s.level}`),
                      })}
                      status={
                        issueAt(`profiles.${active}.steps.${s.level}.offsetMin`).length &&
                        (showErrors || serverErrors.length)
                          ? 'error'
                          : undefined
                      }
                      onChange={(v) =>
                        editStep(s.level, (x) => (x.offsetMin = v == null ? null : Math.round(v)))
                      }
                    />
                    {errorsFor(`profiles.${active}.steps.${s.level}.offsetMin`)}
                  </>
                ),
            },
            {
              title: t('settings.ladder.col.recipients'),
              dataIndex: 'recipients',
              render: (_: unknown, s) =>
                s.level === 0 ? (
                  <Typography.Text>{t('settings.ladder.assignee_backup')}</Typography.Text>
                ) : (
                  <RecipientsCell
                    step={s}
                    levels={view.levels}
                    levelName={levelName}
                    onChange={(fn) => editStep(s.level, fn)}
                    errors={(p) => errorsFor(`profiles.${active}.steps.${s.level}.${p}`)}
                    errorPrefix={`profiles.${active}.steps.${s.level}`}
                  />
                ),
            },
          ]}
        />
        <Space direction="vertical" style={{ width: '100%', marginTop: 16 }}>
          <Input
            value={reason}
            maxLength={300}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t('settings.ladder.reason')}
            aria-label={t('settings.ladder.reason')}
          />
          <Space wrap>
            <Button
              type="primary"
              loading={saving}
              disabled={!dirty || saving}
              onClick={() => void submit()}
            >
              {saveLabel}
            </Button>
            <Button
              disabled={!dirty || saving}
              onClick={() => {
                setDraft(clone(view.config));
                setShowErrors(false);
              }}
            >
              {t('settings.ladder.discard')}
            </Button>
            <Button
              disabled={saving}
              onClick={() => {
                setDraft(clone(view.default));
                setActive(0);
              }}
            >
              {t('settings.ladder.restore_seed')}
            </Button>
            {showErrors && issues.length > 0 && (
              <Typography.Text type="danger" role="alert">
                {t('settings.ladder.blocked', { count: issues.length })}
              </Typography.Text>
            )}
          </Space>
        </Space>
      </Card>
      <ChainPreview branchId={branchId} onBranch={setBranchId} levelName={levelName} />
      <OrgChangeHost />
    </Space>
  );
}

function AddProfile({
  verticals,
  disabled,
  onAdd,
}: {
  verticals: { code: string; name: string }[];
  disabled: boolean;
  onAdd: (vertical: LadderProfile['vertical'], priority: LadderProfile['priority']) => void;
}) {
  const { t } = useTranslation();
  const [vertical, setVertical] = useState<string | null>(null);
  const [priority, setPriority] = useState<string | null>(null);
  return (
    <Space.Compact>
      <Select
        style={{ width: 150 }}
        aria-label={t('settings.ladder.vertical')}
        value={vertical}
        onChange={setVertical}
        options={[
          { value: null, label: t('settings.ladder.all_verticals') },
          ...verticals.map((v) => ({ value: v.code, label: v.name })),
        ]}
      />
      <Select
        style={{ width: 150 }}
        aria-label={t('settings.ladder.priority_label')}
        value={priority}
        onChange={setPriority}
        options={[
          { value: null, label: t('settings.ladder.all_priorities') },
          ...LADDER_PRIORITIES.map((p) => ({
            value: p,
            label: t(`settings.ladder.priority.${p}`),
          })),
        ]}
      />
      <Button
        icon={<PlusOutlined />}
        disabled={disabled || (vertical === null && priority === null)}
        onClick={() =>
          onAdd(vertical as LadderProfile['vertical'], priority as LadderProfile['priority'])
        }
      >
        {t('settings.ladder.add_profile')}
      </Button>
    </Space.Compact>
  );
}

function RecipientsCell({
  step,
  levels,
  levelName,
  onChange,
  errors,
  errorPrefix,
}: {
  step: LadderStep;
  levels: { rank: number; name: string }[];
  levelName: (rank: number) => string;
  onChange: (fn: (s: LadderStep) => void) => void;
  errors: (p: string) => React.ReactNode;
  errorPrefix: string;
}) {
  const { t } = useTranslation();
  const free = levels.filter((l) => l.rank <= 8 && !step.recipients.some((r) => r.rank === l.rank));
  return (
    <Space direction="vertical" size={4} style={{ width: '100%' }}>
      {step.recipients.map((r, i) => (
        <Space key={r.rank} wrap>
          <Tag color="blue">{levelName(r.rank)}</Tag>
          <Checkbox.Group
            value={r.channels}
            aria-label={t('settings.ladder.channels_for', { level: levelName(r.rank) })}
            options={LADDER_CHANNELS.map((c) => ({
              value: c,
              label: t(`settings.ladder.channel.${c}`),
            }))}
            onChange={(v) => onChange((s) => (s.recipients[i]!.channels = v as typeof r.channels))}
          />
          <Button
            type="text"
            danger
            icon={<DeleteOutlined />}
            aria-label={t('settings.ladder.remove_recipient', { level: levelName(r.rank) })}
            onClick={() => onChange((s) => s.recipients.splice(i, 1))}
          />
          {errors(`recipients.${i}.channels`)}
          {errors(`recipients.${i}.rank`)}
        </Space>
      ))}
      {errors('recipients')}
      <Select
        style={{ minWidth: 220 }}
        placeholder={t('settings.ladder.add_recipient')}
        aria-label={t('settings.ladder.add_recipient')}
        value={null}
        disabled={!free.length}
        options={free.map((l) => ({ value: l.rank, label: l.name }))}
        onChange={(rank: number) =>
          onChange((s) =>
            s.recipients.push({
              rank,
              // a higher-up added at Critical (Director, MD) is told by push and WhatsApp
              channels:
                s.level === LADDER_CRITICAL_LEVEL && rank <= 3 ? ['PUSH', 'WHATSAPP'] : ['PUSH'],
            }),
          )
        }
        data-testid={`${errorPrefix}-add`}
        suffixIcon={<PlusOutlined />}
      />
    </Space>
  );
}

function ChainPreview({
  branchId,
  onBranch,
  levelName,
}: {
  branchId?: string;
  onBranch: (id?: string) => void;
  levelName: (rank: number) => string;
}) {
  const { t } = useTranslation();
  const branches = useQuery({
    queryKey: ['settings', 'branches-all'],
    queryFn: async () =>
      (await api.get<{ data: BranchOption[] }>('/lookups/branches', { params: { pageSize: 100 } }))
        .data.data,
    meta: { silent: true },
  });
  const chain = useBranchChain(branchId);
  return (
    <Card size="small" title={t('settings.ladder.chain_title')}>
      <Typography.Paragraph type="secondary">
        {t('settings.ladder.chain_hint')}
      </Typography.Paragraph>
      <Select
        showSearch
        allowClear
        optionFilterProp="label"
        style={{ minWidth: 260, marginBottom: 12 }}
        placeholder={t('settings.scope.choose_branch')}
        aria-label={t('settings.scope.choose_branch')}
        loading={branches.isPending}
        status={branches.isError ? 'error' : undefined}
        value={branchId}
        onChange={onBranch}
        options={(branches.data ?? []).map((b) => ({
          value: b.id,
          label: b.code ? `${b.name} (${b.code})` : b.name,
        }))}
      />
      {branchId && (
        <QueryState
          query={chain}
          skeleton={{ variant: 'detail' }}
          isEmpty={(c) => c.steps.length === 0}
          empty={{ title: t('settings.ladder.chain_empty') }}
        >
          {(c) => (
            <Descriptions size="small" column={1} bordered>
              {c.steps.map((s) => (
                <Descriptions.Item key={s.employeeId} label={s.levelName ?? levelName(s.levelRank)}>
                  {s.name}
                </Descriptions.Item>
              ))}
            </Descriptions>
          )}
        </QueryState>
      )}
      {!branchId && (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={t('settings.scope.choose_branch_first')}
        />
      )}
    </Card>
  );
}
