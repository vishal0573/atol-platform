/**
 * SMS rules (docs/design/05 section 5): which failed WhatsApp alerts fall back to SMS, how an SMS is split into
 * parts (cost is per part) and how the DLT template variables are filled.
 */

/** WhatsApp template code -> DLT SMS template code (fallback only, critical events). */
export const SMS_FALLBACK: Readonly<Record<string, string>> = {
  otp_login: 'sms_otp',
  requirement_posted: 'sms_requirement_urgent',
  broker_selected: 'sms_broker_selected',
  requirement_cancelled: 'sms_requirement_cancelled',
  vehicle_details_reminder: 'sms_vehicle_pending',
  escalation_alert: 'sms_escalation',
};

type Payload = Record<string, unknown>;

const text = (p: Payload, ...names: string[]): string => {
  const vars = (p['vars'] && typeof p['vars'] === 'object' ? p['vars'] : {}) as Payload;
  for (const n of names)
    for (const src of [vars, p]) {
      const v = src[n];
      if (typeof v === 'string' && v.trim()) return v.trim();
      if (typeof v === 'number') return String(v);
    }
  return '-';
};

/**
 * Whether the failed WhatsApp message may fall back, and with which variables `v1..vn`. Only urgent requirements
 * fall back for "requirement posted", and only escalation levels 3 and 4 for escalations (design 05 section 5).
 */
export function smsFallbackFor(
  waTemplateCode: string,
  payload: Payload,
  helpdeskPhone: string,
): { code: string; vars: Record<string, string> } | null {
  const code = SMS_FALLBACK[waTemplateCode];
  if (!code) return null;
  const phone = helpdeskPhone || '-';
  switch (waTemplateCode) {
    case 'otp_login':
      return { code, vars: { v1: text(payload, 'otp') } };
    case 'requirement_posted': {
      const urgent =
        payload['urgent'] === true || text(payload, 'priority').toUpperCase() === 'URGENT';
      if (!urgent) return null;
      return {
        code,
        vars: {
          v1: text(payload, 'req_no', 'number'),
          v2: text(payload, 'route'),
          v3: text(payload, 'vehicle'),
          v4: text(payload, 'deadline'),
          v5: phone,
        },
      };
    }
    case 'broker_selected':
      return {
        code,
        vars: { v1: text(payload, 'req_no', 'number'), v2: text(payload, 'rate'), v3: phone },
      };
    case 'requirement_cancelled':
      return { code, vars: { v1: text(payload, 'req_no', 'number') } };
    case 'vehicle_details_reminder':
      return { code, vars: { v1: text(payload, 'req_no', 'number'), v2: phone } };
    case 'escalation_alert': {
      const level = Number(text(payload, 'level'));
      if (!(level >= 3)) return null;
      return {
        code,
        vars: {
          v1: String(level),
          v2: text(payload, 'task_type', 'type'),
          v3: text(payload, 'ref', 'req_no', 'number'),
          v4: text(payload, 'overdue_min', 'minutes'),
        },
      };
    }
    default:
      return null;
  }
}

/** Fills `{{v1}}..` of a stored SMS template body. */
export function renderSms(body: string, vars: Record<string, string>): string {
  return body.replace(/{{\s*(v\d+)\s*}}/g, (_m, k: string) => vars[k] ?? '-');
}

// GSM 03.38 basic set; the extension table characters cost two septets
const GSM_BASIC =
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ\u001bÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà';
const GSM_EXT = '^{}\\[~]|€\f';

/** Number of SMS parts: 160 / 153 per part for GSM text, 70 / 67 for Unicode (Hindi). */
export function smsParts(message: string): { parts: number; unicode: boolean; length: number } {
  let septets = 0;
  let unicode = false;
  for (const ch of message) {
    if (GSM_BASIC.includes(ch)) septets += 1;
    else if (GSM_EXT.includes(ch)) septets += 2;
    else {
      unicode = true;
      break;
    }
  }
  if (!unicode) {
    return {
      unicode: false,
      length: septets,
      parts: septets <= 160 ? 1 : Math.ceil(septets / 153),
    };
  }
  const units = message.length; // UTF-16 code units, what the networks count
  return { unicode: true, length: units, parts: units <= 70 ? 1 : Math.ceil(units / 67) };
}

/** MSG91 expects the number with country code and no plus. */
export function msisdn(raw: string): string {
  const d = raw.replace(/\D/g, '');
  if (d.length === 10) return `91${d}`;
  return d;
}
