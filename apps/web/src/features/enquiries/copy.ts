import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { useCopyEnquiry } from './api';

/**
 * "Copy" on the list and the detail (US-M03-09): creates the DRAFT on the server, then opens it for editing so the
 * dates can be filled in. The mutation is idempotent and `pending` disables the button (double-submit protection).
 */
export function useCopyAndEdit() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const mutation = useCopyEnquiry();
  const copy = async (id: string) => {
    if (mutation.isPending) return;
    try {
      const draft = await mutation.mutateAsync(id);
      notify.success(t('enq.copy.done', { number: draft.number }));
      navigate(`/enquiries/${draft.id}/edit`);
    } catch (e) {
      notify.error(errorMessage(toAppError(e)));
    }
  };
  return { copy, pending: mutation.isPending };
}
