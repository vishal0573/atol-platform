import { checkAttachment, cleanHtml, findPlaceholders } from './attachments';
import { median } from './median';

describe('attachments and reply text', () => {
  it('blocks executables and oversize files', () => {
    expect(checkAttachment('invoice.pdf', 1024, 15)).toBe('OK');
    expect(checkAttachment('run.EXE', 10, 15)).toBe('TYPE_BLOCKED');
    expect(checkAttachment('big.pdf', 16 * 1024 * 1024, 15)).toBe('TOO_LARGE');
  });

  it('removes scripts and handlers from HTML', () => {
    const out = cleanHtml('<p onclick="x()">Hi</p><script>alert(1)</script>');
    expect(out).toContain('Hi');
    expect(out).not.toMatch(/script|onclick/);
  });

  it('finds unfilled placeholders', () => {
    expect(findPlaceholders('Rate is [rate to be added] for [vehicle]')).toHaveLength(2);
    expect(findPlaceholders('Rate is Rs 18,000')).toHaveLength(0);
  });

  it('takes the median', () => {
    expect(median([])).toBeNull();
    expect(median([10, 30, 20])).toBe(20);
    expect(median([10, 20, 30, 40])).toBe(25);
  });
});
