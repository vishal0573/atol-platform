import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { useAuthStore } from '@/stores/authStore';
import { demandKeys, ifMatch, type Enquiry } from './api';
import { useCopyAndEdit } from './copy';

export type Dialog =
  'pause' | 'extend' | 'rate_sent' | 'close' | 'cancel' | 'reopen' | 'convert' | null;

const invalidateKeys = [
  demandKeys.enquiries as unknown as string[],
  demandKeys.placements as unknown as string[],
];

/** State, permissions and the lifecycle mutation of the enquiry record (W-ENQ-06). */
export function useEnquiryDetail(e: Enquiry, refetch: () => void) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const canPost = usePermission('enquiries.post');
  const canCreate = usePermission('enquiries.create');
  const copier = useCopyAndEdit();
  const canClose = usePermission('enquiries.close');
  const canRateSent = usePermission('enquiries.rate_sent');
  const canConvertA = usePermission('enquiries.convert');
  const canConvertB = usePermission('placements.create');
  const canQuotes = usePermission('quotes.view_all');
  const canClientRate = useAuthStore((s) => !!s.me?.fieldGroups?.includes('client_rate'));
  const has = (a: string) => e.actions.includes(a);

  const act = useIdempotentMutation<{ path: string; body: object }, unknown>({
    mutationFn: async ({ path, body }, config) =>
      (
        await api.post(
          `/enquiries/${e.id}/${path}`,
          { version: e.version, ...body },
          ifMatch(e.version, config),
        )
      ).data,
    invalidate: invalidateKeys,
  });
  const quick = async (path: string, okKey: string) => {
    try {
      await act.mutateAsync({ path, body: {} });
      notify.success(t(okKey));
    } catch {
      /* the query client shows the translated error toast */
    }
  };

  const closeOutcomes = (['WON', 'LOST', 'NO_RESPONSE'] as const).filter((o) =>
    has(o === 'WON' ? 'close_won' : o === 'LOST' ? 'close_lost' : 'close_no_response'),
  );

  const close = () => setDialog(null);
  const conflict = () => {
    close();
    refetch();
  };
  const done = (msgKey: string) => notify.success(t(msgKey));

  return {
    e,
    t,
    navigate,
    dialog,
    setDialog,
    needsConfirm,
    setNeedsConfirm,
    canPost,
    canCreate,
    canClose,
    canRateSent,
    canConvertA,
    canConvertB,
    canQuotes,
    canClientRate,
    copier,
    has,
    act,
    quick,
    closeOutcomes,
    close,
    conflict,
    done,
  };
}

export type EnquiryDetailCtl = ReturnType<typeof useEnquiryDetail>;
