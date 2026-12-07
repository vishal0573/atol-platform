import { EditOutlined, PlusOutlined } from '@ant-design/icons';
import { selectProps } from './fields';
import { PageContainer } from '@ant-design/pro-components';
import { Alert, App, Button, Card, Flex, Input, Select, Space, Switch, Typography } from 'antd';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage, handleApiError } from '@/api/errorHandler';
import { isAppError, toAppError } from '@/api/problem';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { FormDrawer } from '@/components/FormDrawer';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { ListToolbar } from '@/components/ListToolbar';
import { useListParams } from '@/hooks/useListParams';
import { usePermission } from '@/hooks/usePermission';
import {
  orgKeys,
  useDesignations,
  useLevels,
  useVerticals,
  type Designation,
  type LevelRow,
  type Vertical,
} from './api';
import { withFieldErrors } from './formUtils';
import { designationSchema, type DesignationValues } from './schemas';
import { ActiveChip, CancelButton, toOptions } from './ui';
import { z } from 'zod';
import { orgWrite, savedToast, ChangeNotice, useSubmitLabel, OrgChangeHost } from './orgWrite';

/** W-ORG-03: verticals, levels and designations (US-M01-03, -04, -06). */
export default function LevelsPage() {
  const { t } = useTranslation();
  return (
    <PageContainer title={t('org.levels.title')}>
      <Flex vertical gap={16}>
        <LevelMatrix />
        <Designations />
      </Flex>
      <OrgChangeHost />
    </PageContainer>
  );
}

// ---------------------------------------------------------------- level switches
const LOCKED_RANKS = new Set([1, 2]); // levels 1-2 can never be off (R-43)

function LevelMatrix() {
  const { t } = useTranslation();
  const canEdit = usePermission('org.levels');
  const levels = useLevels();
  const verticals = useVerticals();
  const [changes, setChanges] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const [rename, setRename] = useState<LevelRow | null>(null);

  const saveLabel = useSubmitLabel(t('common.button.save'));
  const save = useIdempotentMutation<{ verticalId: string; levelId: string; isEnabled: boolean }[]>(
    {
      mutationFn: (items, config) => orgWrite('put', '/vertical-levels', { items }, config),
      invalidate: [orgKeys.levels, orgKeys.verticalLevels],
    },
  );

  const query = {
    data: levels.data && verticals.data ? { data: levels.data } : undefined,
    isPending: levels.isPending || verticals.isPending,
    isError: levels.isError || verticals.isError,
    isFetching: levels.isFetching || verticals.isFetching,
    error: levels.error ?? verticals.error,
    refetch: () => Promise.all([levels.refetch(), verticals.refetch()]),
  };

  const keyOf = (levelId: string, verticalId: string) => `${levelId}:${verticalId}`;
  const enabled = (l: LevelRow, v: Vertical) =>
    changes[keyOf(l.id, v.id)] ??
    l.verticals.find((x) => x.verticalId === v.id)?.isEnabled ??
    false;

  const columns = useMemo<AdminColumn<LevelRow>[]>(
    () => [
      { key: 'rank', title: t('org.levels.rank'), width: 80, render: (l) => l.rank },
      { key: 'name', title: t('org.field.name'), card: 'title', render: (l) => l.name },
      ...(verticals.data ?? []).map<AdminColumn<LevelRow>>((v) => ({
        key: v.id,
        title: v.name,
        render: (l) => (
          <Switch
            checked={enabled(l, v)}
            disabled={!canEdit || LOCKED_RANKS.has(l.rank)}
            onChange={(on) => setChanges((c) => ({ ...c, [keyOf(l.id, v.id)]: on }))}
            checkedChildren={t('org.levels.on')}
            unCheckedChildren={t('org.levels.off')}
            aria-label={t('org.levels.switch_aria', { level: l.name, vertical: v.name })}
          />
        ),
      })),
      {
        key: 'actions',
        title: t('org.field.actions'),
        card: 'actions',
        render: (l) =>
          canEdit && (
            <Button size="small" type="link" icon={<EditOutlined />} onClick={() => setRename(l)}>
              {t('org.levels.rename')}
            </Button>
          ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, verticals.data, canEdit, changes],
  );

  const pending = Object.keys(changes).filter((k) => {
    const [levelId, verticalId] = k.split(':');
    const l = levels.data?.find((x) => x.id === levelId);
    const current = l?.verticals.find((x) => x.verticalId === verticalId)?.isEnabled ?? false;
    return changes[k] !== current;
  });

  const onSave = async () => {
    setError(null);
    const items = pending.map((k) => {
      const [levelId = '', verticalId = ''] = k.split(':');
      return { verticalId, levelId, isEnabled: changes[k] === true };
    });
    try {
      await save.mutateAsync(items);
      setChanges({});
      savedToast(t('org.toast.saved'));
    } catch (e) {
      setError(errorMessage(toAppError(e)));
    }
  };

  return (
    <Card title={t('org.levels.matrix_title')}>
      <Typography.Paragraph type="secondary">{t('org.levels.matrix_hint')}</Typography.Paragraph>
      {error && (
        <Alert type="error" showIcon role="alert" message={error} style={{ marginBottom: 12 }} />
      )}
      <AdminTable
        ariaLabel={t('org.levels.matrix_title')}
        query={query as never}
        columns={columns}
        rowKey={(l) => l.id}
      />
      {canEdit && (
        <Flex gap={8} style={{ marginTop: 12 }} align="center" wrap>
          <Button
            type="primary"
            disabled={pending.length === 0}
            loading={save.isPending}
            onClick={() => void onSave()}
          >
            {saveLabel}
          </Button>
          {pending.length > 0 && (
            <Button onClick={() => setChanges({})}>{t('common.button.reset')}</Button>
          )}
          {pending.length > 0 && (
            <Typography.Text type="secondary">
              {t('org.levels.pending', { count: pending.length })}
            </Typography.Text>
          )}
        </Flex>
      )}
      <FormDrawer open={!!rename} title={t('org.levels.rename')} onClose={() => setRename(null)}>
        {rename && (
          <RenameLevelForm
            level={rename}
            onDone={() => setRename(null)}
            onCancel={() => setRename(null)}
          />
        )}
      </FormDrawer>
    </Card>
  );
}

const renameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'val.required')
    .max(60, vmsg('val.max_length', { n: 60 })),
});

function RenameLevelForm({
  level,
  onDone,
  onCancel,
}: {
  level: LevelRow;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const form = useZodForm(renameSchema, { name: level.name });
  const save = useIdempotentMutation<{ name: string }>({
    mutationFn: (v, config) => orgWrite('patch', `/levels/${level.id}`, v, config),
    invalidate: [orgKeys.all],
  });
  return (
    <Form<{ name: string }>
      name="rename-level"
      form={form}
      submitLabel={useSubmitLabel(t('common.button.save'))}
      extra={<CancelButton onCancel={onCancel} />}
      onSubmit={withFieldErrors(async (v) => {
        await save.mutateAsync(v);
        savedToast(t('org.toast.saved'));
        onDone();
      })}
    >
      <FormField<{ name: string }>
        name="name"
        label={t('org.levels.level_name', { rank: level.rank })}
      />
    </Form>
  );
}

// ---------------------------------------------------------------- designations
function Designations() {
  const { t } = useTranslation();
  const canEdit = usePermission('org.levels');
  const lp = useListParams();
  const verticals = useVerticals();
  const levels = useLevels();
  const query = useDesignations(lp.params);
  const [edit, setEdit] = useState<Designation | 'new' | null>(null);
  const toggle = useIdempotentMutation<{ id: string; isActive: boolean }>({
    mutationFn: (v, config) =>
      orgWrite('patch', `/designations/${v.id}`, { isActive: v.isActive }, config),
    invalidate: [orgKeys.all],
    onSuccess: () => savedToast(t('org.toast.saved')),
  });

  const columns: AdminColumn<Designation>[] = [
    { key: 'name', title: t('org.field.name'), card: 'title', render: (d) => d.name },
    { key: 'vertical', title: t('org.employee.vertical'), render: (d) => d.vertical.name },
    {
      key: 'level',
      title: t('org.levels.level'),
      render: (d) => `${d.level.rank} - ${d.level.name}`,
    },
    {
      key: 'employees',
      title: t('org.designation.employees'),
      priority: 2,
      render: (d) => d._count?.employees ?? 0,
    },
    {
      key: 'status',
      title: t('org.field.status'),
      card: 'badge',
      render: (d) => <ActiveChip active={d.isActive} />,
    },
    {
      key: 'actions',
      title: t('org.field.actions'),
      card: 'actions',
      render: (d) =>
        canEdit && (
          <Space size={0}>
            <Button size="small" type="link" onClick={() => setEdit(d)}>
              {t('org.action.edit')}
            </Button>
            <Button
              size="small"
              type="link"
              danger={d.isActive}
              loading={toggle.isPending && toggle.variables?.id === d.id}
              onClick={() =>
                toggle
                  .mutateAsync({ id: d.id, isActive: !d.isActive })
                  .catch((e) => handleApiError(e))
              }
            >
              {t(d.isActive ? 'org.action.deactivate' : 'org.action.activate')}
            </Button>
          </Space>
        ),
    },
  ];

  return (
    <Card title={t('org.designation.title')}>
      <ListToolbar
        action={
          canEdit ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setEdit('new')}>
              {t('org.designation.add')}
            </Button>
          ) : undefined
        }
      >
        <Input.Search
          allowClear
          value={lp.search}
          onChange={(e) => lp.setSearch(e.target.value)}
          placeholder={t('org.search_placeholder')}
          aria-label={t('org.search_placeholder')}
          style={{ width: 220 }}
        />
        <Select
          allowClear
          value={lp.filters.verticalId}
          onChange={(v) => lp.setFilter('verticalId', v)}
          options={toOptions(verticals.data)}
          placeholder={t('org.employee.vertical')}
          aria-label={t('org.employee.vertical')}
          style={{ width: 170 }}
        />
      </ListToolbar>
      <AdminTable
        ariaLabel={t('org.designation.title')}
        query={query}
        columns={columns}
        rowKey={(d) => d.id}
        page={lp.page}
        pageSize={lp.pageSize}
        onPageChange={lp.onPageChange}
        empty={{
          filtered: lp.isFiltered,
          onClearFilters: lp.clear,
          title: lp.isFiltered ? undefined : t('org.designation.empty'),
        }}
      />
      <FormDrawer
        open={edit !== null}
        title={edit && edit !== 'new' ? t('org.designation.edit') : t('org.designation.add')}
        onClose={() => setEdit(null)}
      >
        <DesignationForm
          item={edit && edit !== 'new' ? edit : undefined}
          verticals={verticals.data ?? []}
          levels={levels.data ?? []}
          onDone={() => setEdit(null)}
          onCancel={() => setEdit(null)}
        />
      </FormDrawer>
    </Card>
  );
}

function DesignationForm({
  item,
  verticals,
  levels,
  onDone,
  onCancel,
}: {
  item?: Designation;
  verticals: Vertical[];
  levels: LevelRow[];
  onDone: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const form = useZodForm(designationSchema, {
    name: item?.name ?? '',
    verticalId: item?.verticalId ?? '',
    levelId: item?.levelId ?? '',
  });
  const save = useIdempotentMutation<DesignationValues & { confirm?: boolean }>({
    mutationFn: ({ confirm, ...v }, config) =>
      item
        ? orgWrite(
            'patch',
            `/designations/${item.id}`,
            { name: v.name, levelId: v.levelId, ...(confirm ? { confirm: true } : {}) },
            config,
          )
        : orgWrite('post', '/designations', v, config),
    invalidate: [orgKeys.all],
  });
  const askConfirm = () =>
    new Promise<boolean>((resolve) =>
      modal.confirm({
        title: t('org.designation.confirm_remap_title'),
        content: t('org.designation.confirm_remap', { count: item?._count?.employees ?? 0 }),
        okText: t('org.action.yes'),
        cancelText: t('common.button.cancel'),
        onOk: () => resolve(true),
        onCancel: () => resolve(false),
      }),
    );

  return (
    <Form<DesignationValues>
      name="designation"
      form={form}
      submitLabel={useSubmitLabel(t('common.button.save'))}
      extra={<CancelButton onCancel={onCancel} />}
      onSubmit={withFieldErrors(async (v) => {
        try {
          await save.mutateAsync(v);
        } catch (e) {
          // Remapping a level with people attached needs a confirmation (US-M01-04 #2).
          if (isAppError(e) && e.code === 'CONFIRMATION_REQUIRED') {
            if (!(await askConfirm())) return;
            await save.mutateAsync({ ...v, confirm: true });
          } else throw e;
        }
        savedToast(t('org.toast.saved'));
        onDone();
      })}
    >
      <ChangeNotice />
      <FormField<DesignationValues> name="name" label={t('org.field.name')} />
      <FormField<DesignationValues>
        name="verticalId"
        label={t('org.employee.vertical')}
        render={(f, invalid, id) => (
          <Select
            id={id}
            {...selectProps(f)}
            disabled={!!item}
            status={invalid ? 'error' : undefined}
            options={toOptions(verticals)}
            placeholder={t('org.field.choose')}
          />
        )}
      />
      <FormField<DesignationValues>
        name="levelId"
        label={t('org.levels.level')}
        render={(f, invalid, id) => (
          <Select
            id={id}
            {...selectProps(f)}
            status={invalid ? 'error' : undefined}
            options={levels.map((l) => ({ value: l.id, label: `${l.rank} - ${l.name}` }))}
            placeholder={t('org.field.choose')}
          />
        )}
      />
    </Form>
  );
}
