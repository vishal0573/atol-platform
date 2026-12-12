import { PageContainer } from '@ant-design/pro-components';
import { Space } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { QueryState } from '@/components/QueryState';
import { RecordHistoryButton } from '@/features/audit/RecordHistory';
import { POLL_MS, useEnquiry, type Enquiry } from './api';
import { EnquiryDialogs } from './EnquiryDialogs';
import { EnquiryHeader } from './EnquiryHeader';
import { EnquiryTabs } from './EnquiryTabs';
import { useRequirementLive } from './live';
import { useEnquiryDetail } from './useEnquiryDetail';

/** W-ENQ-06: enquiry record with lifecycle actions driven by the server's `actions[]`. */
export default function EnquiryDetailPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { connected } = useRequirementLive();
  const query = useEnquiry(id, connected ? false : POLL_MS);
  return (
    <PageContainer
      title={query.data?.number ?? t('enq.detail.title')}
      extra={query.data ? <RecordHistoryButton entity="Enquiry" id={query.data.id} /> : undefined}
      breadcrumb={{
        items: [
          { title: <Link to="/enquiries">{t('enq.list.title')}</Link> },
          { title: query.data?.number ?? '' },
        ],
      }}
    >
      <QueryState query={query} skeleton={{ variant: 'detail' }}>
        {(e) => <Detail e={e} refetch={() => void query.refetch()} />}
      </QueryState>
    </PageContainer>
  );
}

function Detail({ e, refetch }: { e: Enquiry; refetch: () => void }) {
  const c = useEnquiryDetail(e, refetch);
  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      <EnquiryHeader c={c} />
      <EnquiryTabs c={c} />
      <EnquiryDialogs c={c} />
    </Space>
  );
}
