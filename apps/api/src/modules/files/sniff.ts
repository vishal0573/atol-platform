/**
 * Content sniffing by magic bytes (file-type v19 is ESM only and this API is CommonJS, D-72). The declared
 * extension and mime from the client are never trusted: the stored mime comes from here.
 */
export type SniffedKind = 'pdf' | 'jpg' | 'png' | 'xlsx' | 'mp4';

const MIME: Record<SniffedKind, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  png: 'image/png',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  mp4: 'video/mp4',
};

export const mimeOf = (k: SniffedKind): string => MIME[k];

export function sniff(buf: Buffer, fileName = ''): SniffedKind | null {
  if (buf.length < 12) return null;
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'pdf';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return 'png';
  if (buf.subarray(4, 8).toString('latin1') === 'ftyp') return 'mp4';
  // an xlsx is a zip; the name must say so too, otherwise any zip would pass
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04)
    return /\.xlsx$/i.test(fileName) && buf.includes(Buffer.from('xl/')) ? 'xlsx' : null;
  return null;
}
