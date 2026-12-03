import { PageContainer } from '@ant-design/pro-components';
import { Breadcrumb } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { QueryState } from '@/components/QueryState';
import { NotFoundPage } from '@/pages/SimplePages';
import { useUrlState } from '@/hooks/useUrlState';
import { useScoreDetail, type SubjectType } from './api';
import { ScorecardBody } from './ScorecardBody';
import { ScorePeriodFilter, periodFromUrl } from './ui';

const TYPES: Record<string, SubjectType> = {
  employee: 'EMPLOYEE',
  branch: 'BRANCH',
  vendor: 'VENDOR',
};
const BACK: Record<SubjectType, string> = {
  EMPLOYEE: 'employee',
  BRANCH: 'branch',
  VENDOR: 'broker',
};

/** W-ANA-07: one scorecard (branch, employee or broker) reached from the league table. */
export default function ScorecardPage() {
  const { t } = useTranslation();
  const { subjectType = '', subjectId = '' } = useParams();
  const type = TYPES[subjectType.toLowerCase()];
  const url = useUrlState();
  const period = periodFromUrl(url.values);
  const q = useScoreDetail(type ?? 'BRANCH', subjectId, period, !!type);
  if (!type) return <NotFoundPage />;
  return (
    <PageContainer
      title={q.data?.name ?? t('scorecards.title')}
      subTitle={q.data?.code ?? undefined}
      breadcrumbRender={false}
      content={
        <Breadcrumb
          items={[
            { title: <Link to="/reports/scorecards">{t('scorecards.nav.league')}</Link> },
            {
              title: (
                <Link to={`/reports/scorecards?view=${BACK[type]}`}>
                  {t(`scorecards.view.${BACK[type]}`)}
                </Link>
              ),
            },
            { title: q.data?.name ?? '\u2026' },
          ]}
        />
      }
    >
      <ScorePeriodFilter value={period} onChange={url.set} />
      <QueryState query={q} skeleton={{ variant: 'detail' }} isEmpty={() => false}>
        {(d) => <ScorecardBody d={d} period={period} />}
      </QueryState>
    </PageContainer>
  );
}
