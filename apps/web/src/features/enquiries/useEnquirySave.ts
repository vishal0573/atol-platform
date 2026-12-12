import { api } from '@/api/axios';
import { emailKeys } from '@/features/email/api';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { demandKeys, ifMatch, type Enquiry } from './api';
import type { EmailPrefillState } from './prefill';

/** Create (plain or from an email thread) or patch an enquiry; idempotent, invalidates the enquiry lists. */
export function useEnquirySave(
  enquiry: Enquiry | undefined,
  fromEmail: EmailPrefillState | undefined,
) {
  return useIdempotentMutation<Record<string, unknown>, Enquiry>({
    mutationFn: async (body, config) =>
      fromEmail && !enquiry
        ? // the documented path: creates the enquiry and links the thread in one idempotent call
          (
            await api.post<Enquiry>(
              `/email/threads/${fromEmail.emailThreadId}/create-enquiry`,
              body,
              config,
            )
          ).data
        : enquiry
          ? (
              await api.patch<Enquiry>(
                `/enquiries/${enquiry.id}`,
                { ...body, version: enquiry.version },
                ifMatch(enquiry.version, config),
              )
            ).data
          : (await api.post<Enquiry>('/enquiries', body, config)).data,
    invalidate: [
      demandKeys.enquiries as unknown as string[],
      ...(fromEmail ? [emailKeys.all as unknown as string[]] : []),
    ],
  });
}
