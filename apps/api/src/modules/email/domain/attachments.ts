import sanitizeHtml from 'sanitize-html';

/** Extensions never stored (executables and scripts): malware risk, M18 US-M18-13 (scan assumed). */
const BLOCKED_EXT = new Set([
  'exe',
  'bat',
  'cmd',
  'com',
  'scr',
  'msi',
  'js',
  'jse',
  'vbs',
  'vbe',
  'wsf',
  'ps1',
  'jar',
  'apk',
  'dll',
  'lnk',
  'sh',
  'iso',
]);

export type AttachmentVerdict = 'OK' | 'TOO_LARGE' | 'TYPE_BLOCKED';

export function extensionOf(fileName: string): string {
  const i = fileName.lastIndexOf('.');
  return i < 0 ? '' : fileName.slice(i + 1).toLowerCase();
}

/** Size / type policy for one attachment (limits in MB come from `email.attachments`). */
export function checkAttachment(
  fileName: string,
  sizeBytes: number,
  maxMb: number,
): AttachmentVerdict {
  if (BLOCKED_EXT.has(extensionOf(fileName))) return 'TYPE_BLOCKED';
  if (sizeBytes > maxMb * 1024 * 1024) return 'TOO_LARGE';
  return 'OK';
}

/** Stored and sent HTML goes through sanitize-html (package catalog): no scripts, handlers or remote forms. */
export function cleanHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: sanitizeHtml.defaults.allowedTags.concat(['img', 'span', 'h1', 'h2', 'u']),
    allowedAttributes: {
      a: ['href', 'name', 'target', 'rel'],
      img: ['src', 'alt', 'width', 'height'],
      '*': ['style'],
    },
    allowedSchemes: ['http', 'https', 'mailto', 'cid', 'data'],
    allowedStyles: { '*': { color: [/.*/], 'text-align': [/.*/], 'font-weight': [/.*/] } },
    transformTags: { a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer' }) },
  });
}

/** Plain text -> minimal safe HTML (paragraphs and line breaks). */
export function textToHtml(text: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return text
    .split(/\n{2,}/)
    .map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** `[rate to be added]`-style placeholders left in a draft block the send (M18 US-M18-09 edge case). */
export function findPlaceholders(text: string): string[] {
  return [...text.matchAll(/\[([^\]\n]{2,60})\]/g)].map((m) => m[1] as string);
}
