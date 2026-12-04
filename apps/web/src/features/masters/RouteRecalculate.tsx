import { ReloadOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, Button, Flex, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { usePermission } from '@/hooks/usePermission';
import { formatIndianNumber } from '@atol/shared';

interface DistanceResult {
  routeId: string;
  distanceKm: number | null;
  source: string | null;
  fetchedAt: string | null;
  queued: boolean;
  enabled: boolean;
}

type Phase =
  | { s: 'idle' }
  | { s: 'working' }
  | { s: 'done'; km: number | null; source: string | null; changed: boolean }
  | { s: 'queued' }
  | { s: 'not_configured' }
  | { s: 'error'; message: string };

export const POLL_EVERY_MS = 2000;
export const POLL_TRIES = 8;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * M22 "Recalculate": asks the maps service for a fresh road distance (the API queues the lookup, so
 * the result is polled for a few seconds). The new value replaces a manual one and the source returns
 * to the calculated source. Needs `masters.manage`; the server enforces it too.
 */
export function RouteRecalculate({
  routeId,
  onUpdated,
}: {
  routeId: string;
  /** Called with the new distance so the form can show it without marking itself changed. */
  onUpdated?: (km: number | null) => void;
}) {
  const { t } = useTranslation();
  const can = usePermission('masters.manage');
  const qc = useQueryClient();
  const [phase, setPhase] = useState<Phase>({ s: 'idle' });
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  if (!can) return null;

  const get = async (refresh: boolean) =>
    (
      await api.get<DistanceResult>('/geo/distance', {
        params: { routeId, ...(refresh ? { refresh: true } : {}) },
      })
    ).data;

  const run = async () => {
    setPhase({ s: 'working' });
    try {
      const first = await get(true);
      if (!alive.current) return;
      if (!first.enabled) return setPhase({ s: 'not_configured' });
      let cur = first;
      if (first.queued) {
        let tries = 0;
        while (tries < POLL_TRIES && cur.fetchedAt === first.fetchedAt) {
          await sleep(POLL_EVERY_MS);
          if (!alive.current) return;
          cur = await get(false);
          tries += 1;
        }
        if (cur.fetchedAt === first.fetchedAt) return setPhase({ s: 'queued' });
      }
      if (!alive.current) return;
      setPhase({
        s: 'done',
        km: cur.distanceKm,
        source: cur.source,
        changed: cur.fetchedAt !== first.fetchedAt || !first.queued,
      });
      onUpdated?.(cur.distanceKm);
      void qc.invalidateQueries({ queryKey: ['masters'] });
    } catch (e) {
      if (!alive.current) return;
      const err = toAppError(e);
      if (err.code === 'PROVIDER_UNAVAILABLE') setPhase({ s: 'not_configured' });
      else setPhase({ s: 'error', message: errorMessage(err) });
    }
  };

  const km = (v: number | null) => formatIndianNumber(v ?? 0);
  return (
    <Flex vertical gap={8} data-testid="route-recalculate">
      <div>
        <Button
          icon={<ReloadOutlined />}
          loading={phase.s === 'working'}
          onClick={() => void run()}
        >
          {t('routecalc.button')}
        </Button>
      </div>
      <Typography.Text type="secondary">{t('routecalc.hint')}</Typography.Text>
      <div aria-live="polite">
        {phase.s === 'working' && <Alert type="info" showIcon message={t('routecalc.working')} />}
        {phase.s === 'done' && (
          <Alert
            type="success"
            showIcon
            message={t(phase.changed ? 'routecalc.success' : 'routecalc.unchanged', {
              km: km(phase.km),
              source: t(`masters.route.source.${(phase.source ?? 'calculated').toLowerCase()}`, {
                defaultValue: phase.source ?? '',
              }),
            })}
          />
        )}
        {phase.s === 'queued' && <Alert type="info" showIcon message={t('routecalc.queued')} />}
        {phase.s === 'not_configured' && (
          <Alert type="warning" showIcon message={t('routecalc.not_configured')} />
        )}
        {phase.s === 'error' && (
          <Alert
            type="error"
            showIcon
            message={t('routecalc.failed')}
            description={phase.message}
            action={
              <Button size="small" onClick={() => void run()}>
                {t('state.error.retry')}
              </Button>
            }
          />
        )}
      </div>
    </Flex>
  );
}
