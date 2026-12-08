import { LockOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Tag, Tooltip } from 'antd';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { flagKeys, type FeatureFlag } from './api';

/** The phase label of a feature flag: the same one on the flags screen and wherever the switch also appears (D-96). */
export function PhaseTag({ flag }: { flag: Pick<FeatureFlag, 'id' | 'phase' | 'locked'> }) {
  const { t } = useTranslation();
  return flag.locked ? (
    <Tooltip title={t('flags.locked_hint', { n: flag.phase })}>
      <Tag icon={<LockOutlined />} data-testid={`flag-phase-${flag.id}`}>
        {t('flags.phase', { n: flag.phase })} · {t('flags.locked')}
      </Tag>
    </Tooltip>
  ) : (
    <Tag data-testid={`flag-phase-${flag.id}`}>{t('flags.phase', { n: flag.phase })}</Tag>
  );
}

/**
 * The flag behind a setting key (and field of an object setting), when that setting holds a switch of a phase that is not
 * licensed: the screen shows the switch disabled with the phase label. The server refuses the change anyway, this only
 * keeps the screen honest. Without the permission to read the flag list nothing is locked on screen.
 */
export function useAllFlags(): FeatureFlag[] | undefined {
  return useQuery({
    queryKey: flagKeys.flags,
    queryFn: async () => (await api.get<{ data: FeatureFlag[] }>('/feature-flags')).data,
    retry: false,
    staleTime: 60_000,
    meta: { silent: true },
  }).data?.data;
}

export function useFlagLock(settingKey: string, field?: string): FeatureFlag | undefined {
  return useAllFlags()?.find(
    (f) => f.locked && f.settingKey === settingKey && (field === undefined || f.field === field),
  );
}
