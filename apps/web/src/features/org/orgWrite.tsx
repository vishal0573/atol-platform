import { Alert, Input } from 'antd';
import type { AxiosRequestConfig } from 'axios';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { create } from 'zustand';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { FormField, vmsg } from '@/components/Form';
import {
  needsApprovalFor,
  postChangeRequest,
  useNeedsChangeApproval,
  type ChangeKind,
  type OpPayload,
} from '@/features/approvals/changeRequest';
import { ActionDialog } from '@/features/enquiries/ActionDialog';
import { useAuthStore } from '@/stores/authStore';

type Method = 'post' | 'put' | 'patch' | 'delete';

/** Maps a direct write route of the org, employee, role, ladder and trend-alert screens to its change-request kind and operation (G1, D-92, D-95). */
const ROUTES: { method: Method; re: RegExp; kind: ChangeKind; op: string; id?: boolean }[] = [
  { method: 'post', re: /^\/zones$/, kind: 'ORG_STRUCTURE', op: 'ZONE_CREATE' },
  { method: 'patch', re: /^\/zones\/([^/]+)$/, kind: 'ORG_STRUCTURE', op: 'ZONE_UPDATE', id: true },
  { method: 'post', re: /^\/regions$/, kind: 'ORG_STRUCTURE', op: 'REGION_CREATE' },
  {
    method: 'patch',
    re: /^\/regions\/([^/]+)$/,
    kind: 'ORG_STRUCTURE',
    op: 'REGION_UPDATE',
    id: true,
  },
  { method: 'post', re: /^\/branches$/, kind: 'ORG_STRUCTURE', op: 'BRANCH_CREATE' },
  {
    method: 'patch',
    re: /^\/branches\/([^/]+)$/,
    kind: 'ORG_STRUCTURE',
    op: 'BRANCH_UPDATE',
    id: true,
  },
  {
    method: 'put',
    re: /^\/branches\/([^/]+)\/working-hours$/,
    kind: 'ORG_STRUCTURE',
    op: 'BRANCH_WORKING_HOURS',
    id: true,
  },
  {
    method: 'put',
    re: /^\/branches\/([^/]+)\/coverage$/,
    kind: 'ORG_STRUCTURE',
    op: 'BRANCH_COVERAGE',
    id: true,
  },
  { method: 'post', re: /^\/holidays$/, kind: 'ORG_STRUCTURE', op: 'HOLIDAY_CREATE' },
  {
    method: 'delete',
    re: /^\/holidays\/([^/]+)$/,
    kind: 'ORG_STRUCTURE',
    op: 'HOLIDAY_REMOVE',
    id: true,
  },
  { method: 'patch', re: /^\/levels\/([^/]+)$/, kind: 'ORG_LEVELS', op: 'LEVEL_RENAME', id: true },
  { method: 'put', re: /^\/vertical-levels$/, kind: 'ORG_LEVELS', op: 'VERTICAL_LEVELS' },
  { method: 'post', re: /^\/designations$/, kind: 'ORG_LEVELS', op: 'DESIGNATION_CREATE' },
  {
    method: 'patch',
    re: /^\/designations\/([^/]+)$/,
    kind: 'ORG_LEVELS',
    op: 'DESIGNATION_UPDATE',
    id: true,
  },
  { method: 'post', re: /^\/employees$/, kind: 'EMPLOYEES', op: 'EMPLOYEE_CREATE' },
  {
    method: 'patch',
    re: /^\/employees\/([^/]+)$/,
    kind: 'EMPLOYEES',
    op: 'EMPLOYEE_UPDATE',
    id: true,
  },
  {
    method: 'post',
    re: /^\/employees\/([^/]+)\/deactivate$/,
    kind: 'EMPLOYEES',
    op: 'EMPLOYEE_DEACTIVATE',
    id: true,
  },
  {
    method: 'put',
    re: /^\/employees\/([^/]+)\/branches$/,
    kind: 'EMPLOYEES',
    op: 'EMPLOYEE_BRANCHES',
    id: true,
  },
  // roles, user roles, the escalation ladder and the trend alerts (D-95)
  { method: 'post', re: /^\/roles$/, kind: 'ROLE_ADMIN', op: 'ROLE_CREATE' },
  { method: 'patch', re: /^\/roles\/([^/]+)$/, kind: 'ROLE_ADMIN', op: 'ROLE_UPDATE', id: true },
  {
    method: 'delete',
    re: /^\/roles\/([^/]+)$/,
    kind: 'ROLE_ADMIN',
    op: 'ROLE_DEACTIVATE',
    id: true,
  },
  {
    method: 'put',
    re: /^\/users\/([^/]+)\/roles$/,
    kind: 'ROLE_ADMIN',
    op: 'USER_ROLES',
    id: true,
  },
  { method: 'put', re: /^\/escalation-ladder$/, kind: 'ESCALATION_LADDER', op: 'LADDER_SAVE' },
  {
    method: 'put',
    re: /^\/analytics\/trend-alerts\/config$/,
    kind: 'TREND_ALERTS',
    op: 'TREND_CONFIG',
  },
];

export function changeFor(
  method: Method,
  path: string,
  body: unknown,
): { kind: ChangeKind; payload: OpPayload } | null {
  for (const r of ROUTES) {
    if (r.method !== method) continue;
    const m = r.re.exec(path);
    if (m)
      return {
        kind: r.kind,
        payload: { op: r.op, ...(r.id ? { id: m[1] } : {}), body: (body ?? {}) as object },
      };
  }
  return null;
}

interface Pending {
  kind: ChangeKind;
  payload: object;
  done: (sent: boolean) => void;
}
const usePending = create<{ pending: Pending | null; set: (p: Pending | null) => void }>()(
  (set) => ({ pending: null, set: (pending) => set({ pending }) }),
);

/** Resolves true when the request was sent, false when the dialog was closed without sending. */
const proposeChange = (kind: ChangeKind, payload: object) =>
  new Promise<boolean>((done) => usePending.getState().set({ kind, payload, done }));

/** The permission each kind is guarded by (the server's `/me` says for which codes this user sends requests). */
const KIND_CODE: Partial<Record<ChangeKind, string>> = {
  ORG_STRUCTURE: 'org.manage',
  ORG_LEVELS: 'org.levels',
  EMPLOYEES: 'employees.manage',
  ROLE_ADMIN: 'access.roles',
  ESCALATION_LADDER: 'config.manage',
  TREND_ALERTS: 'analytics.config',
};

const viaApprovalNow = (code = 'org.manage') => needsApprovalFor(useAuthStore.getState().me, code);

/**
 * One write of the org / employee area. For an MD / Director the change is not applied: the "send for approval" dialog
 * (mounted once per page with `<OrgChangeHost />`) asks for the reason and posts the change request. Everyone else
 * calls the direct route as before. Closing the dialog without sending resolves too, and nothing is applied.
 */
export async function orgWrite<T = unknown>(
  method: Method,
  path: string,
  body: unknown,
  config?: AxiosRequestConfig,
): Promise<{ data: T; sent?: boolean }> {
  const c = changeFor(method, path, body);
  if (c && viaApprovalNow(KIND_CODE[c.kind])) {
    return { data: undefined as T, sent: await proposeChange(c.kind, c.payload) };
  }
  return method === 'delete' ? api.delete<T>(path, config) : api[method]<T>(path, body, config);
}

/** "Saved" toast for direct writes only: a change request already got its "sent for approval" message. */
export function savedToast(text: string, code?: string) {
  if (!viaApprovalNow(code)) notify.success(text);
}

const schema = z.object({
  reason: z
    .string({ required_error: 'val.required' })
    .trim()
    .min(5, vmsg('val.min_length', { n: 5 }))
    .max(300, vmsg('val.max_length', { n: 300 })),
});

/** The send-for-approval dialog of the screens that use `orgWrite`; mount once in each page that writes under these codes. */
export function OrgChangeHost() {
  const { t } = useTranslation();
  const { pending, set } = usePending();
  const close = () => {
    pending?.done(false);
    set(null);
  };
  return (
    <ActionDialog
      open={!!pending}
      title={t('approvals.change.dialog_title')}
      intro={t('approvals.change.dialog_intro')}
      okText={t('approvals.change.send')}
      schema={schema}
      defaults={{ reason: '' }}
      onClose={close}
      onSubmit={async (v) => {
        if (!pending) return;
        await postChangeRequest(pending.kind, pending.payload, v.reason);
        pending.done(true);
        notify.success(t('approvals.msg.requested'));
      }}
    >
      {() => (
        <FormField
          name="reason"
          label={t('approvals.field.reason_required')}
          render={(f, invalid, id) => (
            <Input.TextArea
              id={id}
              rows={3}
              maxLength={300}
              value={f.value ?? ''}
              onChange={f.onChange}
              status={invalid ? 'error' : undefined}
            />
          )}
        />
      )}
    </ActionDialog>
  );
}

/** Notice above an org / employee form for MD / Director: this is a request, not a save. */
export function ChangeNotice({ code }: { code?: string } = {}) {
  const { t } = useTranslation();
  const via = useNeedsChangeApproval(code);
  if (!via) return null;
  return (
    <Alert
      type="info"
      showIcon
      style={{ marginBottom: 16 }}
      message={t('org.change.notice')}
      data-testid="change-notice"
    />
  );
}

/** Label of a submit button: "Send for approval" instead of the given save label. */
export function useSubmitLabel(label: string, code?: string): string {
  const { t } = useTranslation();
  return useNeedsChangeApproval(code) ? t('approvals.change.send') : label;
}
