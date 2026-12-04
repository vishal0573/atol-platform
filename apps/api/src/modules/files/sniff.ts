/**
 * Content sniffing by magic bytes (file-type v19 is ESM only and this API is CommonJS, D-72). The declared
 * extension and mime from the client are never trusted: the stored mime comes from here.
 */
export type SniffedKind = 'pdf' | 'jpg' | 'png' | 'xlsx' | 'xls' | 'docx' | 'msg' | 'eml' | 'mp4';

const MIME: Record<SniffedKind, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  png: 'image/png',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  msg: 'application/vnd.ms-outlook',
  eml: 'message/rfc822',
  mp4: 'video/mp4',
};

const OLE2 = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
// the first header line of a saved email: a known header name, a colon
const EML_HEAD =
  /^(received|from|to|date|subject|mime-version|return-path|delivered-to|message-id|x-[\w-]+):/i;

export const mimeOf = (k: SniffedKind): string => MIME[k];

export function sniff(buf: Buffer, fileName = ''): SniffedKind | null {
  if (buf.length < 12) return null;
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return 'png';
  if (buf.subarray(4, 8).toString('latin1') === 'ftyp') return 'mp4';
  // an xlsx is a zip; the name must say so too, otherwise any zip would pass
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    if (/\.xlsx$/i.test(fileName) && buf.includes(Buffer.from('xl/'))) return 'xlsx';
    if (/\.docx$/i.test(fileName) && buf.includes(Buffer.from('word/'))) return 'docx';
    return null;
  }
  // legacy Office / Outlook compound files share one signature; the name tells them apart
  if (buf.subarray(0, 8).equals(OLE2)) {
    if (/\.xls$/i.test(fileName)) return 'xls';
    if (/\.msg$/i.test(fileName)) return 'msg';
    return null;
  }
  // a saved email is plain text: it must be named .eml, hold no NUL bytes and start with a mail header
  if (/\.eml$/i.test(fileName)) {
    const head = buf.subarray(0, 4096);
    if (head.includes(0)) return null;
    return EML_HEAD.test(head.toString('latin1').trimStart()) ? 'eml' : null;
  }
  return null;
}
