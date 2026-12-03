import { Button, Tour, type TourProps } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/axios';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { useAuthStore } from '@/stores/authStore';
import { helpKeys, useTour } from './api';
import { useTourStore } from './tourStore';

/**
 * First-login tour (W-HLP-02): AntD Tour with the steps from `GET /help/tour`. It opens only while the server says
 * `show` (never seen, or replay requested), can be skipped at any step, and records DONE or SKIPPED once.
 * Steps have no anchor element, so they appear centred and work on any screen size.
 */
export function GuidedTour() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const authed = useAuthStore((s) => s.status === 'authenticated');
  const replay = useTourStore((s) => s.replay);
  const stop = useTourStore((s) => s.stop);
  const q = useTour(authed, replay);
  const [closedCode, setClosedCode] = useState<string | null>(null);
  const [current, setCurrent] = useState(0);

  const finish = useIdempotentMutation<{ code: string; status: 'DONE' | 'SKIPPED' }, unknown>({
    mutationFn: async ({ code, status }, config) =>
      (await api.post(`/help/tour/${encodeURIComponent(code)}/finish`, { status }, config)).data,
  });

  const tour = q.data;
  if (!tour || !tour.show || tour.steps.length === 0) return null;
  const key = `${tour.code}:${tour.version}:${replay ? 'r' : 'f'}`;
  const open = closedCode !== key;

  const end = (status: 'DONE' | 'SKIPPED') => {
    setClosedCode(key);
    setCurrent(0);
    stop();
    finish.mutate(
      { code: tour.code, status },
      { onSuccess: () => void qc.invalidateQueries({ queryKey: helpKeys.all }) },
    );
  };

  const total = tour.steps.length;
  const steps: TourProps['steps'] = tour.steps.map((s, i) => ({
    title: t('help.tour.step', { n: i + 1, total }),
    description: s.text,
    target: null,
    closable: false,
  }));

  return (
    <Tour
      open={open}
      current={current}
      onChange={setCurrent}
      onClose={() => end('SKIPPED')}
      steps={steps}
      actionsRender={(_origin, { current: i, total: n }) => [
        <Button key="skip" type="link" onClick={() => end('SKIPPED')}>
          {t('help.tour.skip')}
        </Button>,
        i > 0 && (
          <Button key="prev" onClick={() => setCurrent(i - 1)}>
            {t('help.tour.prev')}
          </Button>
        ),
        i < n - 1 ? (
          <Button key="next" type="primary" onClick={() => setCurrent(i + 1)}>
            {t('help.tour.next')}
          </Button>
        ) : (
          <Button key="done" type="primary" onClick={() => end('DONE')}>
            {t('help.tour.done')}
          </Button>
        ),
      ]}
      mask
      arrow={false}
    />
  );
}
