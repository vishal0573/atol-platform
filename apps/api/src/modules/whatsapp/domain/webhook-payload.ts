import { parsePhoneNumberFromString } from 'libphonenumber-js';
/** Splits a Meta WhatsApp webhook body into independently processed, individually deduplicated events. */

export type WaEventKind = 'message' | 'status' | 'template' | 'quality' | 'account';

export interface WaEvent {
  /** Unique per provider: the dedupe key of `webhook_events(provider, event_id)`. */
  eventId: string;
  kind: WaEventKind;
  phoneNumberId?: string;
  /** The item plus the `metadata` / `contacts` of the change it came from. */
  data: Record<string, unknown>;
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' ? (v as Obj) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | undefined =>
  typeof v === 'string' ? v : typeof v === 'number' ? String(v) : undefined;

export function extractEvents(body: unknown): WaEvent[] {
  const events: WaEvent[] = [];
  for (const entry of arr(obj(body)['entry'])) {
    const e = obj(entry);
    const time = str(e['time']) ?? '';
    for (const change of arr(e['changes'])) {
      const c = obj(change);
      const field = str(c['field']);
      const value = obj(c['value']);
      const metadata = obj(value['metadata']);
      const phoneNumberId = str(metadata['phone_number_id']);
      const contacts = arr(value['contacts']);
      if (field === 'messages') {
        for (const m of arr(value['messages'])) {
          const id = str(obj(m)['id']);
          if (id)
            events.push({
              eventId: `msg:${id}`,
              kind: 'message',
              phoneNumberId,
              data: { message: m, metadata, contacts },
            });
        }
        for (const s of arr(value['statuses'])) {
          const id = str(obj(s)['id']);
          const status = str(obj(s)['status']);
          if (id && status)
            events.push({
              eventId: `st:${id}:${status}`,
              kind: 'status',
              phoneNumberId,
              data: { status: s, metadata },
            });
        }
      } else if (field === 'message_template_status_update') {
        const id = str(value['message_template_id']) ?? str(value['message_template_name']) ?? '';
        events.push({
          eventId: `tpl:${id}:${str(value['event']) ?? ''}:${time}`,
          kind: 'template',
          data: { value },
        });
      } else if (field === 'phone_number_quality_update') {
        const phone = str(value['display_phone_number']) ?? phoneNumberId ?? '';
        events.push({
          eventId: `ql:${phone}:${str(value['event']) ?? ''}:${time}`,
          kind: 'quality',
          phoneNumberId,
          data: { value },
        });
      } else if (
        field === 'account_update' ||
        field === 'account_alerts' ||
        field === 'account_review_update'
      ) {
        events.push({
          eventId: `ac:${str(e['id']) ?? ''}:${field}:${str(value['event']) ?? ''}:${time}`,
          kind: 'account',
          data: { field, value },
        });
      }
    }
  }
  return events;
}

/** Normalises a WhatsApp id (digits, country code, no plus) and returns the last 10 digits used to match vendor contacts. */
/**
 * Full E.164 digits (no plus) of a WhatsApp id such as `919876543210`; used for exact vendor-contact matching.
 * Null when it is not a valid international number.
 */
export const waE164 = (phone: string): string | null => {
  const digits = phone.replace(/\D/g, '');
  const parsed = parsePhoneNumberFromString(`+${digits}`);
  return parsed?.isValid() ? parsed.number.replace(/^\+/, '') : null;
};

export const last10 = (phone: string): string => phone.replace(/\D/g, '').slice(-10);
