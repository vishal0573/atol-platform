import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/axios';

export type FieldType = 'secret' | 'multiline' | 'text' | 'url' | 'bool' | 'number' | 'select';

export interface IntegrationField {
  name: string;
  type: FieldType;
  secret: boolean;
  required: boolean;
  set: boolean;
  /** Secrets: bullets plus the last 4 characters. Other settings: the value. */
  hint: string | null;
  /** Where the value in use comes from: saved here, or the server settings file. */
  source: 'admin' | 'server' | null;
  /** False for file paths on the server (shown, not editable here). */
  editable: boolean;
  options?: string[];
}

export interface IntegrationStatus {
  key: string;
  enabled: boolean;
  configured: boolean;
  restartToApply: boolean;
  testNeeds: 'mobile' | 'email' | null;
  fields: IntegrationField[];
}

export interface TestResult {
  ok: boolean;
  code: string;
  detail?: string;
}

export const integrationKeys = { all: ['admin', 'integrations'] as const };

export const useIntegrations = () =>
  useQuery({
    queryKey: integrationKeys.all,
    staleTime: 30_000,
    queryFn: async () => (await api.get<IntegrationStatus[]>('/admin/integrations')).data,
  });

/** Save values of one integration; `null` clears a saved value (the server value applies again). */
export function useSaveIntegration(key: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { values: Record<string, string | null>; currentPassword: string }) =>
      (await api.put<IntegrationStatus[]>(`/admin/integrations/${key}`, body)).data,
    onSuccess: (data) => qc.setQueryData(integrationKeys.all, data),
  });
}

/** Full value of one secret field after the password check (D-114). Never cached. */
export async function revealIntegrationField(
  key: string,
  field: string,
  currentPassword: string,
): Promise<string> {
  const res = await api.post<{ values: Record<string, string> }>(
    `/admin/integrations/${key}/reveal`,
    { field, currentPassword },
  );
  return res.data.values[field] ?? '';
}

export async function testIntegration(
  key: string,
  target: { mobile?: string; email?: string },
): Promise<TestResult> {
  return (await api.post<TestResult>(`/admin/integrations/${key}/test`, target)).data;
}
