import type { Language } from '@prisma/client';

export interface TemplateButton {
  /** FLOW = one-tap quote form, URL = dynamic link button, CALL = phone button, QUICK_REPLY = reply chip. */
  type: 'FLOW' | 'URL' | 'CALL' | 'QUICK_REPLY';
  text: string;
  /** Variable that fills the dynamic part (URL token, flow token). */
  variable?: string;
}

export interface TemplateLike {
  code: string;
  language: Language;
  body: string;
  variables: string[];
  waTemplateName: string | null;
  buttons: unknown;
}

export class TemplateVariableError extends Error {
  constructor(readonly variable: string) {
    super(`Missing template variable "${variable}"`);
    this.name = 'TemplateVariableError';
  }
}

/** Names callers may use for a variable (older payloads use `number`, not `req_no`). */
const ALIASES: Record<string, string[]> = {
  req_no: ['number', 'requirementNumber'],
  staff_name: ['contact_name'],
};

export const langCode = (l: Language): 'en' | 'hi' => (l === 'HI' ? 'hi' : 'en');

export function bodyVariables(body: string): string[] {
  const out: string[] = [];
  for (const m of body.matchAll(/{{\s*([\w]+)\s*}}/g)) {
    const name = m[1] as string;
    if (!out.includes(name)) out.push(name);
  }
  return out;
}

export function parseButtons(raw: unknown): TemplateButton[] {
  return Array.isArray(raw)
    ? (raw as TemplateButton[]).filter((b) => b && typeof b.type === 'string')
    : [];
}

/** Flat lookup: `payload.vars.x`, then `payload.x`, then the aliases. Numbers are stringified. */
export function lookupVariable(payload: Record<string, unknown>, name: string): string | undefined {
  const vars = (
    payload['vars'] && typeof payload['vars'] === 'object' ? payload['vars'] : {}
  ) as Record<string, unknown>;
  for (const key of [name, ...(ALIASES[name] ?? [])]) {
    for (const src of [vars, payload]) {
      const v = src[key];
      if (typeof v === 'string' && v.trim() !== '') return v;
      if (typeof v === 'number' || typeof v === 'bigint') return String(v);
    }
  }
  return undefined;
}

/** Meta forbids newlines, tabs and 4+ spaces inside a parameter. */
const clean = (s: string): string =>
  s
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/ {4,}/g, '   ')
    .trim();

/** Cloud API `components` for a template send. Throws TemplateVariableError when a value is missing (never sends a gap). */
export function buildComponents(t: TemplateLike, payload: Record<string, unknown>): unknown[] {
  const components: unknown[] = [];
  const names = t.variables.length ? t.variables : bodyVariables(t.body);
  if (names.length) {
    components.push({
      type: 'body',
      parameters: names.map((n) => {
        const v = lookupVariable(payload, n);
        if (v === undefined) throw new TemplateVariableError(n);
        return { type: 'text', text: clean(v) };
      }),
    });
  }
  parseButtons(t.buttons).forEach((b, index) => {
    if (b.type === 'URL' && b.variable) {
      const v = lookupVariable(payload, b.variable);
      if (v === undefined) throw new TemplateVariableError(b.variable);
      components.push({
        type: 'button',
        sub_type: 'url',
        index: String(index),
        parameters: [{ type: 'text', text: v }],
      });
    } else if (b.type === 'FLOW') {
      const v = lookupVariable(payload, b.variable ?? 'flow_token');
      if (v === undefined) throw new TemplateVariableError(b.variable ?? 'flow_token');
      components.push({
        type: 'button',
        sub_type: 'flow',
        index: String(index),
        parameters: [{ type: 'action', action: { flow_token: v } }],
      });
    }
  });
  return components;
}

/** Human preview with `{{name}}` replaced by the given values (missing ones stay visible). */
export function renderBody(body: string, values: Record<string, unknown>): string {
  return body.replace(
    /{{\s*(\w+)\s*}}/g,
    (whole, name: string) => lookupVariable(values, name) ?? whole,
  );
}

const SAMPLES: Record<string, string> = {
  req_no: 'PL-1042',
  route: 'Mumbai to Bengaluru',
  vehicle: '32 ft Container',
  qty: '2',
  loading_time: 'Today 6:00 pm',
  deadline: '10:45 am',
  contact_name: 'Rakesh',
  branch: 'Mumbai',
  minutes_left: '15',
  rate: '23,500',
  staff_name: 'Rakesh',
  reason: 'Customer cancelled the load',
  token: 'a8Xk2',
  code: '123456',
};
export const sampleFor = (name: string): string => SAMPLES[name] ?? 'Sample';

/**
 * Body for `POST /{waba}/message_templates`: named variables become positional `{{1}}..`, with a sample value each
 * (Meta requires them). The template name is `waTemplateName`, language en / hi.
 */
/** Template codes older callers use, mapped to the catalogue code (requirements module sends `requirement_new`). */
const CODE_ALIASES: Record<string, string> = {
  requirement_new: 'requirement_posted',
  requirement_extended: 'deadline_extended',
};
export const resolveTemplateCode = (code: string): string => CODE_ALIASES[code] ?? code;

export function toMetaSubmission(t: TemplateLike & { category: string }): Record<string, unknown> {
  if (t.category === 'AUTHENTICATION') {
    // Meta fixes the wording of authentication templates: only the options are submitted
    return {
      name: t.waTemplateName,
      language: langCode(t.language),
      category: t.category,
      components: [
        { type: 'BODY', add_security_recommendation: true },
        { type: 'FOOTER', code_expiration_minutes: 10 },
        { type: 'BUTTONS', buttons: [{ type: 'OTP', otp_type: 'COPY_CODE', text: 'Copy code' }] },
      ],
    };
  }
  const names = t.variables.length ? t.variables : bodyVariables(t.body);
  const text = t.body.replace(/{{\s*(\w+)\s*}}/g, (_w, n: string) => `{{${names.indexOf(n) + 1}}}`);
  const components: unknown[] = [
    {
      type: 'BODY',
      text,
      ...(names.length ? { example: { body_text: [names.map(sampleFor)] } } : {}),
    },
  ];
  const buttons = parseButtons(t.buttons)
    .filter((b) => b.type !== 'CALL' && b.type !== 'FLOW')
    .map((b) =>
      b.type === 'URL'
        ? {
            type: 'URL',
            text: b.text,
            url: 'https://app.atol.example/q/{{1}}',
            example: ['https://app.atol.example/q/a8Xk2'],
          }
        : { type: 'QUICK_REPLY', text: b.text },
    );
  if (buttons.length) components.push({ type: 'BUTTONS', buttons });
  return {
    name: t.waTemplateName,
    language: langCode(t.language),
    category: t.category,
    components,
  };
}
