import { CHANGE_APPROVAL_CODES, needsChangeApproval } from '@atol/shared';
import { Input } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { FormField, vmsg } from '@/components/Form';
import { ActionDialog } from '@/features/enquiries/ActionDialog';
import { useAuthStore, type Me } from '@/stores/authStore';

export type ChangeKind =
  | 'ROLE_PERMISSIONS'
  | 'ROLE_FIELD_GROUPS'
  | 'SETTING'
  | 'AI_SETTINGS'
  | 'FUNNEL_TARGETS'
  | 'ORG_STRUCTURE'
  | 'ORG_LEVELS'
  | 'EMPLOYEES'
  | 'ROLE_ADMIN'
  | 'ESCALATION_LADDER'
  | 'TREND_ALERTS'
  | 'SETTING_RESET'
  | 'INTEGRATION_SETTINGS';

/**
 * Operations of the three org / employee kinds (payload `{ op, id?, body }`, body = the body of the direct route).
 * ORG_STRUCTURE: ZONE_CREATE, ZONE_UPDATE, REGION_CREATE, REGION_UPDATE, BRANCH_CREATE, BRANCH_UPDATE,
 * BRANCH_WORKING_HOURS, BRANCH_COVERAGE, HOLIDAY_CREATE, HOLIDAY_REMOVE (id, empty body).
 * ORG_LEVELS: LEVEL_RENAME, VERTICAL_LEVELS, DESIGNATION_CREATE, DESIGNATION_UPDATE.
 * EMPLOYEES: EMPLOYEE_CREATE, EMPLOYEE_UPDATE, EMPLOYEE_DEACTIVATE, EMPLOYEE_BRANCHES.
 * ROLE_ADMIN: ROLE_CREATE, ROLE_UPDATE, ROLE_DEACTIVATE (id, empty body), USER_ROLES (id = the user).
 * ESCALATION_LADDER: LADDER_SAVE (`{ config, expectedVersion, reason? }`). TREND_ALERTS: TREND_CONFIG.
 * SETTING_RESET: SETTING_RESET (`{ key, scope, scopeId? }`).
 * INTEGRATION_SETTINGS: `{ integration, values }` (no op; secrets are sealed by the server).
 */
export interface OpPayload {
  op: string;
  id?: string;
  body: object;
}

/**
 * Does a write under permission `code` go through a change request for this user (doc 03 "A" cells, G1, D-97)? The server
 * says so in `/me` (`changeApproval`): MD / Director for every administrative code, the administrator for roles and field
 * groups only (and not while no MD / Director exists). `code` defaults to the organisation area.
 */
export function needsApprovalFor(me: Me | null | undefined, code = 'org.manage'): boolean {
  if (!me) return false;
  if (me.changeApproval) return me.changeApproval.includes(code);
  // an older server that does not send the list: the MD / Director rule of G1
  return (
    needsChangeApproval((me.roles ?? []).map((r) => r.code)) &&
    (CHANGE_APPROVAL_CODES as readonly string[]).includes(code)
  );
}

export function useNeedsChangeApproval(code = 'org.manage'): boolean {
  return useAuthStore((s) => needsApprovalFor(s.me, code));
}

export async function postChangeRequest(kind: ChangeKind, payload: object, reason: string) {
  return (
    await api.post(
      '/change-requests',
      { kind, payload, reason },
      { headers: { 'Idempotency-Key': crypto.randomUUID() } },
    )
  ).data as { id: string; status: 'PENDING' };
}

const schema = z.object({
  reason: z
    .string({ required_error: 'val.required' })
    .trim()
    .min(5, vmsg('val.min_length', { n: 5 }))
    .max(300, vmsg('val.max_length', { n: 300 })),
});

/**
 * "Send for approval" dialog: asks for the reason, posts the change request and says it was sent. Use `ask(kind, payload)`
 * from the Save button of an administrative editor when `useNeedsChangeApproval()` is true.
 */
export function useSendForApproval(onSent?: () => void) {
  const { t } = useTranslation();
  const [req, setReq] = useState<{ kind: ChangeKind; payload: object } | null>(null);
  const dialog = (
    <ActionDialog
      open={!!req}
      title={t('approvals.change.dialog_title')}
      intro={t('approvals.change.dialog_intro')}
      okText={t('approvals.change.send')}
      schema={schema}
      defaults={{ reason: '' }}
      onClose={() => setReq(null)}
      onSubmit={async (v) => {
        if (!req) return;
        await postChangeRequest(req.kind, req.payload, v.reason);
        notify.success(t('approvals.msg.requested'));
        onSent?.();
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
  return { ask: (kind: ChangeKind, payload: object) => setReq({ kind, payload }), dialog };
}
