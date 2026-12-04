import { signClaims, verifyToken } from './signed-url';
import { sniff } from './sniff';

const KEY = 'unit-test-hmac-key-0123456789';
const claims = { d: 'doc-1', f: 'file-1', u: 'user-1', exp: Math.floor(Date.now() / 1000) + 300 };

describe('signed download URL', () => {
  it('verifies a fresh token', () => {
    const r = verifyToken(signClaims(claims, KEY), KEY);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.claims.d).toBe('doc-1');
  });
  it('rejects an expired token', () => {
    const t = signClaims({ ...claims, exp: Math.floor(Date.now() / 1000) - 1 }, KEY);
    expect(verifyToken(t, KEY)).toEqual({ ok: false, reason: 'EXPIRED' });
  });
  it('rejects a tampered payload and a wrong key', () => {
    const t = signClaims(claims, KEY);
    const [body, sig] = t.split('.') as [string, string];
    const forged = Buffer.from(JSON.stringify({ ...claims, f: 'file-2' })).toString('base64url');
    expect(verifyToken(`${forged}.${sig}`, KEY)).toEqual({ ok: false, reason: 'BAD_SIGNATURE' });
    expect(verifyToken(`${body}.${sig}`, 'another-key-another-key')).toEqual({
      ok: false,
      reason: 'BAD_SIGNATURE',
    });
  });
  it('carries the enquiry marker, and refuses an unknown one', () => {
    const ok = verifyToken(signClaims({ ...claims, k: 'ENQ' }, KEY), KEY);
    expect(ok.ok && ok.claims.k).toBe('ENQ');
    const bad = signClaims({ ...claims, k: 'OTHER' as never }, KEY);
    expect(verifyToken(bad, KEY)).toEqual({ ok: false, reason: 'MALFORMED' });
    const plain = verifyToken(signClaims(claims, KEY), KEY);
    expect(plain.ok && plain.claims.k).toBeUndefined();
  });
  it('rejects malformed input without throwing', () => {
    for (const t of ['', 'x', 'a.b.c', '.', `${'a'.repeat(2000)}.b`])
      expect(verifyToken(t, KEY).ok).toBe(false);
  });
});

describe('content sniffing', () => {
  const pad = (b: number[]) => Buffer.concat([Buffer.from(b), Buffer.alloc(32)]);
  it('recognises pdf, jpg, png and mp4 by magic bytes, not by name', () => {
    expect(sniff(Buffer.concat([Buffer.from('%PDF-1.7'), Buffer.alloc(32)]), 'x.exe')).toBe('pdf');
    expect(sniff(pad([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg');
    expect(sniff(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('png');
    expect(sniff(Buffer.concat([Buffer.alloc(4), Buffer.from('ftypmp42'), Buffer.alloc(8)]))).toBe(
      'mp4',
    );
  });
  it('accepts a zip only as .xlsx with a workbook entry', () => {
    const zip = Buffer.concat([
      Buffer.from([0x50, 0x4b, 3, 4]),
      Buffer.from('xl/workbook.xml'),
      Buffer.alloc(8),
    ]);
    expect(sniff(zip, 'a.xlsx')).toBe('xlsx');
    expect(sniff(zip, 'a.zip')).toBeNull();
  });
  it('rejects scripts and executables', () => {
    expect(sniff(Buffer.from('<script>alert(1)</script>'), 'a.pdf')).toBeNull();
    expect(sniff(Buffer.from('MZ' + 'x'.repeat(40)), 'a.pdf')).toBeNull();
  });
  it('accepts docx, xls, msg and eml only with the matching name and content', () => {
    const zip = (inner: string) =>
      Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.from(inner), Buffer.alloc(8)]);
    expect(sniff(zip('word/document.xml'), 'a.docx')).toBe('docx');
    expect(sniff(zip('word/document.xml'), 'a.xlsx')).toBeNull();
    const ole = pad([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    expect(sniff(ole, 'a.xls')).toBe('xls');
    expect(sniff(ole, 'a.msg')).toBe('msg');
    expect(sniff(ole, 'a.exe')).toBeNull();
    const mail = Buffer.from('From: a@b.in\r\nSubject: RFQ\r\n\r\nPlease quote');
    expect(sniff(mail, 'rfq.eml')).toBe('eml');
    expect(sniff(mail, 'rfq.txt')).toBeNull();
    expect(sniff(Buffer.from('hello world, not a mail header'), 'x.eml')).toBeNull();
    expect(sniff(Buffer.concat([Buffer.from('From: a\n'), Buffer.alloc(40)]), 'x.eml')).toBeNull();
  });
});
