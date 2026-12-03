import { ThunderboltOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { draftKeys, type RateDraft } from './api';

/** "Read rate" under an inbound message: asks the API to read it again; the result is a draft, never a quote. */
export function ExtractRateButton({ messageId }: { messageId: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const can = usePermission('wa.reply');
  const run = useIdempotentMutation<void, { draft: RateDraft | null; created: boolean }>({
    mutationFn: async (_v, config) =>
      (await api.post(`/wa/messages/${messageId}/extract-rate`, {}, config)).data,
    invalidate: [draftKeys.all as unknown as string[]],
    onSuccess: (r) => {
      if (r.draft) {
        notify.success(t('ratedrafts.extracted'));
        navigate(`/whatsapp/rate-drafts/${r.draft.id}`);
      } else notify.info(t('ratedrafts.nothing_found'));
    },
  });
  if (!can) return null;
  return (
    <Button
      size="small"
      type="link"
      icon={<ThunderboltOutlined />}
      loading={run.isPending}
      onClick={() => run.mutate()}
    >
      {t('ratedrafts.read_rate_action')}
    </Button>
  );
}
