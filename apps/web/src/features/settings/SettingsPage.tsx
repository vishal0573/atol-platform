import { PageContainer } from '@ant-design/pro-components';
import { useQuery } from '@tanstack/react-query';
import { Alert, Segmented, Select, Space } from 'antd';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '@/api/axios';
import { EmptyState } from '@/components/EmptyState';
import { QueryState } from '@/components/QueryState';
import { useSettingsView, useSettingWrites } from './api';
import { EmailPanel } from './emailPanels';
import { LadderPanel } from './LadderPanel';
import {
  AppVersionsPanel,
  MatchingPanel,
  QuotesPanel,
  TimersPanel,
  WorkingHoursPanel,
  type PanelCtx,
} from './panels';
import type { SettingScope } from './registry';

const TABS = [
  { key: 'timers', Panel: TimersPanel },
  { key: 'matching', Panel: MatchingPanel },
  { key: 'quotes', Panel: QuotesPanel },
  { key: 'hours', Panel: WorkingHoursPanel },
  { key: 'app-versions', Panel: AppVersionsPanel },
  { key: 'email', Panel: EmailPanel },
  { key: 'ladder', Panel: null },
] as const;

interface BranchOption {
  id: string;
  name: string;
  code?: string;
}

/** Settings (ATOL-221): timers, matching limits, quotes, working hours, minimum app versions. */
export default function SettingsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { tab } = useParams();
  const [sp, setSp] = useSearchParams();
  const scope: SettingScope = sp.get('scope') === 'BRANCH' ? 'BRANCH' : 'GLOBAL';
  const branchId = sp.get('branch') ?? undefined;

  const active = TABS.find((x) => x.key === tab);
  const branches = useQuery({
    queryKey: ['settings', 'branches'],
    queryFn: async () =>
      (await api.get<{ data: BranchOption[] }>('/lookups/branches', { params: { pageSize: 100 } }))
        .data.data,
    enabled: scope === 'BRANCH',
    meta: { silent: true },
  });
  const view = useSettingsView(scope, branchId);
  const writes = useSettingWrites(scope, branchId);

  if (!active) return <Navigate to={`/admin/settings/${TABS[0].key}`} replace />;
  const Panel = active.Panel;
  const setParams = (patch: Record<string, string | undefined>) =>
    setSp(
      (prev) => {
        const n = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (v) n.set(k, v);
          else n.delete(k);
        }
        return n;
      },
      { replace: true },
    );

  const ctx: PanelCtx | null = view.data
    ? { scope, entries: view.data, save: writes.save, reset: writes.reset }
    : null;
  const needBranch = scope === 'BRANCH' && !branchId;

  return (
    <PageContainer
      title={t('settings.title')}
      tabList={TABS.map((x) => ({ key: x.key, tab: t(`settings.tab.${x.key}`) }))}
      tabActiveKey={active.key}
      onTabChange={(k) => navigate({ pathname: `/admin/settings/${k}`, search: sp.toString() })}
    >
      {Panel === null ? (
        <LadderPanel />
      ) : (
        <>
          <Space wrap style={{ marginBottom: 16 }}>
            <Segmented
              value={scope}
              aria-label={t('settings.scope.label')}
              onChange={(v) =>
                setParams({ scope: v === 'BRANCH' ? 'BRANCH' : undefined, branch: undefined })
              }
              options={[
                { value: 'GLOBAL', label: t('settings.scope.global') },
                { value: 'BRANCH', label: t('settings.scope.branch') },
              ]}
            />
            {scope === 'BRANCH' && (
              <Select
                showSearch
                optionFilterProp="label"
                value={branchId}
                onChange={(v) => setParams({ branch: v })}
                loading={branches.isPending}
                placeholder={t('settings.scope.choose_branch')}
                aria-label={t('settings.scope.choose_branch')}
                status={branches.isError ? 'error' : undefined}
                options={(branches.data ?? []).map((b) => ({
                  value: b.id,
                  label: b.code ? `${b.name} (${b.code})` : b.name,
                }))}
                style={{ minWidth: 240 }}
              />
            )}
          </Space>
          {scope === 'GLOBAL' && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message={t('settings.scope.global_note')}
            />
          )}
          {scope === 'BRANCH' && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message={t('settings.scope.branch_note')}
            />
          )}
          {needBranch ? (
            <EmptyState title={t('settings.scope.choose_branch_first')} />
          ) : (
            <QueryState query={view} skeleton={{ variant: 'detail' }}>
              {() => (ctx ? <Panel ctx={ctx} /> : null)}
            </QueryState>
          )}
        </>
      )}
    </PageContainer>
  );
}
