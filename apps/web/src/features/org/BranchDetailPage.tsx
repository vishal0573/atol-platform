import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Flex,
  List,
  Row,
  Select,
  Space,
  Switch,
  TimePicker,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { FormDrawer } from '@/components/FormDrawer';
import { QueryState } from '@/components/QueryState';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import {
  orgKeys,
  useBranch,
  useCoverage,
  useWorkingHours,
  type CoverageRole,
  type CoverageRow,
  type WorkingDay,
} from './api';
import { formatPhone } from './formUtils';
import { LocationSelect } from './LocationSelect';
import { BranchForm } from './StructureForms';
import { ActiveChip, VacantTag } from './ui';
import { orgWrite, savedToast, useSubmitLabel, OrgChangeHost } from './orgWrite';

/** Monday first (week starts Monday, design 04 s2.2); the API uses 0 = Sunday. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const FMT = 'HH:mm';

/** Branch master detail: details, working hours and locations covered (US-M01-02). */
export default function BranchDetailPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const canManage = usePermission('org.manage');
  const branch = useBranch(id);
  const [editing, setEditing] = useState(false);

  return (
    <PageContainer
      title={branch.data?.name ?? t('org.branch.detail')}
      onBack={() => navigate('/admin/org?tab=branches')}
      extra={
        canManage && branch.data
          ? [
              <Button key="edit" icon={<EditOutlined />} onClick={() => setEditing(true)}>
                {t('org.action.edit')}
              </Button>,
            ]
          : undefined
      }
    >
      <QueryState query={branch} skeleton={{ variant: 'detail' }}>
        {(b) => (
          <Flex vertical gap={16}>
            <Card>
              <Descriptions
                column={{ xs: 1, sm: 2, lg: 3 }}
                size="small"
                items={[
                  { key: 'code', label: t('org.field.code'), children: b.code },
                  {
                    key: 'status',
                    label: t('org.field.status'),
                    children: <ActiveChip active={b.isActive} />,
                  },
                  { key: 'zone', label: t('org.field.zone'), children: b.zone.name },
                  { key: 'region', label: t('org.field.region'), children: b.region.name },
                  {
                    key: 'manager',
                    label: t('org.branch.manager'),
                    children: b.managerEmployee ? b.managerEmployee.name : <VacantTag />,
                  },
                  {
                    key: 'city',
                    label: t('org.branch.city'),
                    children: b.location?.name ?? t('common.dash'),
                  },
                  {
                    key: 'phones',
                    label: t('org.branch.phones'),
                    children: b.phones.map(formatPhone).join(', '),
                  },
                  {
                    key: 'address',
                    label: t('org.branch.address'),
                    children: b.address ?? t('common.dash'),
                  },
                ]}
              />
              {!b.managerEmployee && (
                <Alert
                  style={{ marginTop: 12 }}
                  type="warning"
                  showIcon
                  message={t('org.branch.no_manager_warning')}
                />
              )}
            </Card>
            <Row gutter={[16, 16]}>
              <Col xs={24} xl={12}>
                <WorkingHoursCard branchId={id} canManage={canManage} />
              </Col>
              <Col xs={24} xl={12}>
                <CoverageCard branchId={id} canManage={canManage} />
              </Col>
            </Row>
            <FormDrawer
              open={editing}
              title={t('org.branch.edit')}
              onClose={() => setEditing(false)}
            >
              <BranchForm
                item={b}
                onDone={() => setEditing(false)}
                onCancel={() => setEditing(false)}
              />
            </FormDrawer>
          </Flex>
        )}
      </QueryState>
      <OrgChangeHost />
    </PageContainer>
  );
}

// ------------------------------------------------------------------------------ working hours
function WorkingHoursCard({ branchId, canManage }: { branchId: string; canManage: boolean }) {
  const { t } = useTranslation();
  const hours = useWorkingHours(branchId);
  return (
    <Card title={t('org.hours.title')}>
      <QueryState query={hours} skeleton={{ variant: 'detail', rows: 4 }}>
        {(rows) => (
          <HoursEditor
            key={JSON.stringify(rows)}
            branchId={branchId}
            rows={rows}
            canManage={canManage}
          />
        )}
      </QueryState>
    </Card>
  );
}

function HoursEditor({
  branchId,
  rows,
  canManage,
}: {
  branchId: string;
  rows: WorkingDay[];
  canManage: boolean;
}) {
  const { t } = useTranslation();
  const [days, setDays] = useState<WorkingDay[]>(() =>
    [0, 1, 2, 3, 4, 5, 6].map((wd) => {
      const r = rows.find((x) => x.weekday === wd);
      return {
        weekday: wd,
        isOff: r?.isOff ?? true,
        opensAt: r?.opensAt ?? '09:30',
        closesAt: r?.closesAt ?? '18:30',
      };
    }),
  );
  const [error, setError] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const saveLabel = useSubmitLabel(t('common.button.save'));
  const save = useIdempotentMutation<WorkingDay[]>({
    mutationFn: (v, config) =>
      orgWrite(
        'put',
        `/branches/${branchId}/working-hours`,
        {
          days: v.map((d) =>
            d.isOff
              ? { weekday: d.weekday, isOff: true }
              : { weekday: d.weekday, isOff: false, opensAt: d.opensAt, closesAt: d.closesAt },
          ),
        },
        config,
      ),
    invalidate: [orgKeys.hours(branchId), orgKeys.branch(branchId)],
  });

  const patch = (wd: number, p: Partial<WorkingDay>) =>
    setDays((cur) => cur.map((d) => (d.weekday === wd ? { ...d, ...p } : d)));
  const invalid = (d: WorkingDay) => !d.isOff && d.closesAt <= d.opensAt;
  const allOff = days.every((d) => d.isOff);

  const onSave = async () => {
    setShowErrors(true);
    setError(null);
    if (days.some(invalid)) return;
    try {
      await save.mutateAsync(days);
      savedToast(t('org.toast.saved'));
      setShowErrors(false);
    } catch (e) {
      setError(errorMessage(toAppError(e)));
    }
  };

  return (
    <Flex vertical gap={8}>
      <Typography.Text type="secondary">{t('org.hours.hint')}</Typography.Text>
      {error && <Alert type="error" showIcon role="alert" message={error} />}
      {allOff && <Alert type="warning" showIcon message={t('org.hours.all_off')} />}
      {WEEK_ORDER.map((wd) => {
        const d = days.find((x) => x.weekday === wd)!;
        const bad = showErrors && invalid(d);
        return (
          <div key={wd}>
            <Flex gap={12} align="center" wrap>
              <Typography.Text strong style={{ width: 96 }}>
                {t(`org.day.${DAY_KEYS[wd]}`)}
              </Typography.Text>
              <Switch
                checked={!d.isOff}
                disabled={!canManage}
                onChange={(on) => patch(wd, { isOff: !on })}
                checkedChildren={t('org.hours.open')}
                unCheckedChildren={t('org.hours.off')}
                aria-label={t('org.hours.open_aria', { day: t(`org.day.${DAY_KEYS[wd]}`) })}
              />
              {!d.isOff && (
                <TimePicker.RangePicker
                  format={FMT}
                  minuteStep={5}
                  allowClear={false}
                  disabled={!canManage}
                  status={bad ? 'error' : undefined}
                  value={[dayjs(d.opensAt, FMT), dayjs(d.closesAt, FMT)]}
                  onChange={(v) =>
                    v?.[0] &&
                    v[1] &&
                    patch(wd, { opensAt: v[0].format(FMT), closesAt: v[1].format(FMT) })
                  }
                  style={{ maxWidth: '100%' }}
                />
              )}
            </Flex>
            {bad && (
              <Typography.Text type="danger" role="alert">
                {t('org.hours.close_after_open')}
              </Typography.Text>
            )}
          </div>
        );
      })}
      {canManage && (
        <div>
          <Button type="primary" onClick={() => void onSave()} loading={save.isPending}>
            {saveLabel}
          </Button>
        </div>
      )}
    </Flex>
  );
}

// ------------------------------------------------------------------------------ coverage
function CoverageCard({ branchId, canManage }: { branchId: string; canManage: boolean }) {
  const { t } = useTranslation();
  const coverage = useCoverage(branchId);
  return (
    <Card title={t('org.coverage.title')}>
      <QueryState query={coverage} skeleton={{ variant: 'detail', rows: 3 }} isEmpty={() => false}>
        {(rows) => (
          <CoverageEditor
            key={JSON.stringify(rows.map((r) => r.locationId + r.role))}
            branchId={branchId}
            rows={rows}
            canManage={canManage}
          />
        )}
      </QueryState>
    </Card>
  );
}

function CoverageEditor({
  branchId,
  rows,
  canManage,
}: {
  branchId: string;
  rows: CoverageRow[];
  canManage: boolean;
}) {
  const { t } = useTranslation();
  const [items, setItems] = useState<CoverageRow[]>(rows);
  const [pick, setPick] = useState<string | null>(null);
  const [pickLabel, setPickLabel] = useState<string>('');
  const [role, setRole] = useState<CoverageRole>('SERVICE');
  const [error, setError] = useState<string | null>(null);
  const saveLabel = useSubmitLabel(t('common.button.save'));
  const save = useIdempotentMutation<CoverageRow[]>({
    mutationFn: (v, config) =>
      orgWrite(
        'put',
        `/branches/${branchId}/coverage`,
        { items: v.map((i) => ({ locationId: i.locationId, role: i.role })) },
        config,
      ),
    invalidate: [orgKeys.coverage(branchId)],
  });
  const dirty =
    JSON.stringify(items.map((i) => i.locationId + i.role)) !==
    JSON.stringify(rows.map((i) => i.locationId + i.role));

  const add = () => {
    if (!pick || items.some((i) => i.locationId === pick && i.role === role)) return;
    setItems([
      ...items,
      { locationId: pick, role, location: { id: pick, name: pickLabel, state: null, pin: null } },
    ]);
    setPick(null);
  };
  const onSave = async () => {
    setError(null);
    try {
      await save.mutateAsync(items);
      savedToast(t('org.toast.saved'));
    } catch (e) {
      setError(errorMessage(toAppError(e)));
    }
  };

  return (
    <Flex vertical gap={12}>
      <Typography.Text type="secondary">{t('org.coverage.hint')}</Typography.Text>
      {error && <Alert type="error" showIcon role="alert" message={error} />}
      {canManage && (
        <Flex gap={8} wrap>
          <div style={{ flex: '1 1 200px', minWidth: 0 }}>
            <LocationSelect
              value={pick}
              initial={pick ? { id: pick, name: pickLabel } : null}
              onChange={(v, label) => {
                setPick(v);
                setPickLabel(label ?? '');
              }}
              id="coverage-location"
            />
          </div>
          <Select<CoverageRole>
            value={role}
            onChange={setRole}
            aria-label={t('org.coverage.role')}
            options={[
              { value: 'SERVICE', label: t('org.coverage.role_service') },
              { value: 'RETURN_HUB', label: t('org.coverage.role_return_hub') },
            ]}
            style={{ width: 170 }}
          />
          <Button icon={<PlusOutlined />} onClick={add} disabled={!pick}>
            {t('org.action.add')}
          </Button>
        </Flex>
      )}
      <List
        size="small"
        dataSource={items}
        locale={{ emptyText: t('org.coverage.empty') }}
        renderItem={(it) => (
          <List.Item
            actions={
              canManage
                ? [
                    <Button
                      key="rm"
                      type="text"
                      danger
                      icon={<DeleteOutlined />}
                      aria-label={t('org.action.remove')}
                      onClick={() => setItems(items.filter((x) => x !== it))}
                    />,
                  ]
                : undefined
            }
          >
            <Space wrap>
              <Typography.Text>{it.location?.name ?? it.locationId}</Typography.Text>
              <Typography.Text type="secondary">
                {t(
                  it.role === 'SERVICE'
                    ? 'org.coverage.role_service'
                    : 'org.coverage.role_return_hub',
                )}
              </Typography.Text>
            </Space>
          </List.Item>
        )}
      />
      {canManage && (
        <div>
          <Button
            type="primary"
            disabled={!dirty}
            loading={save.isPending}
            onClick={() => void onSave()}
          >
            {saveLabel}
          </Button>
        </div>
      )}
    </Flex>
  );
}
