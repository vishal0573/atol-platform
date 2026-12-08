import { PageContainer } from '@ant-design/pro-components';
import { Alert, Switch, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { notify } from '@/app/notify';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { PhaseTag } from './FlagLock';
import { useToggleFlag, useFeatureFlags, type FeatureFlag } from './api';

/** Feature flags (US-M16-10): switches that apply within seconds, audited by the server; later-phase ones are greyed. */
export default function FeatureFlagsPage() {
  const { t } = useTranslation();
  const query = useFeatureFlags();
  const toggle = useToggleFlag();
  const name = (f: FeatureFlag) => t(`flags.items.${f.id}.name`, { defaultValue: f.id });

  const columns: AdminColumn<FeatureFlag>[] = [
    {
      key: 'flag',
      title: t('flags.col.flag'),
      card: 'title',
      render: (f) => (
        <div style={{ opacity: f.locked ? 0.55 : 1 }}>
          <Typography.Text strong>{name(f)}</Typography.Text>
          <div>
            <Typography.Text type="secondary">
              {t(`flags.items.${f.id}.hint`, { defaultValue: '' })}
            </Typography.Text>
          </div>
        </div>
      ),
    },
    {
      key: 'phase',
      title: t('flags.col.phase'),
      render: (f) => <PhaseTag flag={f} />,
    },
    {
      key: 'state',
      title: t('flags.col.state'),
      card: 'actions',
      render: (f) => (
        <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
          <Switch
            checked={f.enabled}
            disabled={f.locked && !f.enabled}
            loading={toggle.isPending && toggle.variables?.id === f.id}
            aria-label={t('flags.switch_aria', { name: name(f) })}
            checkedChildren={t('flags.state_on')}
            unCheckedChildren={t('flags.state_off')}
            data-testid={`flag-switch-${f.id}`}
            onChange={(enabled) =>
              toggle.mutate(
                { id: f.id, enabled },
                {
                  onSuccess: () =>
                    notify.success(
                      t(enabled ? 'flags.toast.on' : 'flags.toast.off', { name: name(f) }),
                    ),
                },
              )
            }
          />
          {f.overridden && <Tag color="blue">{t('flags.changed')}</Tag>}
        </span>
      ),
    },
    { key: 'story', title: t('flags.col.story'), priority: 3, render: (f) => f.story },
  ];

  return (
    <PageContainer title={t('flags.title')} content={t('flags.intro')}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('flags.marketing_note')}
        action={<Link to="/admin/levels">{t('flags.marketing_link')}</Link>}
      />
      <AdminTable
        query={query}
        columns={columns}
        rowKey={(f) => f.id}
        pageSize={100}
        ariaLabel={t('flags.title')}
        empty={{
          title: t('flags.empty.title'),
          action: <Typography.Text type="secondary">{t('flags.empty.body')}</Typography.Text>,
        }}
      />
    </PageContainer>
  );
}
