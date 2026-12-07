import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';

/** The helpdesk number for the sign-in screen: public, from the setting `help.helpdeskPhone`; null when none is set. */
export const usePublicHelpdesk = () =>
  useQuery({
    queryKey: ['public', 'helpdesk'],
    staleTime: 10 * 60_000,
    retry: false,
    meta: { silent: true },
    queryFn: async () => {
      const phone = (await api.get<{ phone: string | null }>('/public/helpdesk')).data.phone;
      return phone?.trim() ? phone.trim() : null;
    },
  });
