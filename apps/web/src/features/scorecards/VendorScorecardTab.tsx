import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { QueryState } from '@/components/QueryState';
import { useUrlState } from '@/hooks/useUrlState';
import { useScoreDetail } from './api';
import { ScorecardBody } from './ScorecardBody';
import { ScorePeriodFilter, periodFromUrl } from './ui';

/** Scorecard tab on the broker detail (W-BRK-02). Needs scores.view; the caller decides whether to show the tab. */
export default function VendorScorecardTab({ vendorId }: { vendorId: string }) {
  const { t } = useTranslation();
  const url = useUrlState();
  const period = periodFromUrl(url.values);
  const q = useScoreDetail('VENDOR', vendorId, period);
  return (
    <div>
      <ScorePeriodFilter value={period} onChange={url.set} />
      <QueryState query={q} skeleton={{ variant: 'detail' }} isEmpty={() => false}>
        {(d) => <ScorecardBody d={d} period={period} />}
      </QueryState>
      <Link to={`/reports/scorecards/vendor/${vendorId}`}>{t('scorecards.open_full')}</Link>
    </div>
  );
}
