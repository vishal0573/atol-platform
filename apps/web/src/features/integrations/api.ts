import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';

export interface IntegrationField {
  name: string;
  secret: boolean;
  set: boolean;
  /** Secrets: bullets plus the last 4 characters. Other settings: the value. */
  hint: string | null;
}

export interface IntegrationStatus {
  key: string;
  enabled: boolean;
  configured: boolean;
  fields: IntegrationField[];
}

export const integrationKeys = { all: ['admin', 'integrations'] as const };

export const useIntegrations = () =>
  useQuery({
    queryKey: integrationKeys.all,
    staleTime: 30_000,
    queryFn: async () => (await api.get<IntegrationStatus[]>('/admin/integrations')).data,
  });
