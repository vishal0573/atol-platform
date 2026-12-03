/**
 * Rule fallback for promise detection when AI is off (design 06 section 10 keeps AI optional): only the two clearest
 * English/Hinglish forms, "in N minutes/hours" and "by H pm". Anything else needs the AI or the person.
 */
export interface PromiseHit {
  what: string;
  dueAt: Date;
  span: string;
  confidence: number;
}

const IST_MIN = 330;

export function detectPromisesByRule(text: string, sentAt: Date): PromiseHit[] {
  const out: PromiseHit[] = [];
  const t = text.replace(/\s+/g, ' ');
  if (/\b(?:have|had)\s+sent\b|\bmay be able\b|\bwill try\b|\bif possible\b/i.test(t)) return out;
  const rel = /\b(?:in|within)\s+(\d{1,3})\s*(min(?:ute)?s?|hours?|hrs?|ghante|ghanta)\b/i.exec(t);
  const verb =
    /\b(?:will|shall|i'll|we'll|karta hoon|karunga|kar dunga|bhej dunga|batata hoon|call)\b/i;
  if (rel && verb.test(t)) {
    const n = Number(rel[1]);
    const mins = /^min/i.test(rel[2] as string) ? n : n * 60;
    out.push({
      what: 'Follow up as promised',
      dueAt: new Date(sentAt.getTime() + mins * 60_000),
      span: rel[0],
      confidence: 0.7,
    });
  }
  const at = /\bby\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(t);
  if (at && verb.test(t)) {
    let h = Number(at[1]) % 12;
    if (/pm/i.test(at[3] as string)) h += 12;
    const ist = new Date(sentAt.getTime() + IST_MIN * 60_000);
    const due = new Date(
      Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), h, Number(at[2] ?? 0)) -
        IST_MIN * 60_000,
    );
    if (due.getTime() <= sentAt.getTime()) due.setUTCDate(due.getUTCDate() + 1);
    out.push({ what: 'Send as promised', dueAt: due, span: at[0], confidence: 0.65 });
  }
  return out;
}
