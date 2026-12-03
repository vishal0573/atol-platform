import { containsPii, hashPrompt, PiiMasker } from './pii-masker';

describe('PII masker', () => {
  it('masks phones, emails and names before a call, and restores them after', () => {
    const m = new PiiMasker({ names: ['Rakesh Shah'] });
    const out = m.mask('Dear Rakesh Shah, call me on +91 98200 12345 or mail rakesh@client.com');
    expect(out).not.toMatch(/98200|rakesh@|Rakesh/);
    expect(out).toContain('<PHONE_1>');
    expect(out).toContain('<EMAIL_1>');
    expect(out).toContain('<PERSON_1>');
    expect(m.unmask(out)).toContain('rakesh@client.com');
  });

  it('gives the same token to the same value', () => {
    const m = new PiiMasker();
    const out = m.mask('9820012345 and again 9820012345');
    expect(out.match(/<PHONE_1>/g)).toHaveLength(2);
  });

  it('masks a GSTIN only when the checksum is valid', () => {
    const m = new PiiMasker();
    expect(m.mask('GSTIN 27AAPFU0939F1ZV')).toContain('<GSTIN_1>');
    expect(m.mask('code 27AAPFU0939F1ZX')).not.toContain('<GSTIN');
  });

  it('masks PAN, IFSC, account numbers, secrets and vehicle numbers', () => {
    const m = new PiiMasker();
    const out = m.mask(
      'PAN ABCDE1234F IFSC HDFC0001234 a/c no 123456789012 otp is 482913 truck MH12AB1234',
    );
    expect(out).not.toMatch(/ABCDE1234F|HDFC0001234|123456789012|482913|MH12AB1234/);
  });

  it('can keep vehicle numbers for features that need them', () => {
    expect(new PiiMasker({ keepVehicles: true }).mask('truck MH12AB1234')).toContain('MH12AB1234');
  });

  it('leaves plain business text alone', () => {
    const t = 'Need 2 trucks Mumbai to Pune, 18 tonnes steel coils tomorrow';
    expect(new PiiMasker().mask(t)).toBe(t);
  });

  it('detects leaks and hashes prompts deterministically', () => {
    expect(containsPii('call 9820012345')).toBe(true);
    expect(containsPii('nothing here')).toBe(false);
    const a = hashPrompt('s', [{ content: 'x' }]);
    expect(a).toHaveLength(64);
    expect(hashPrompt('s', [{ content: 'x' }])).toBe(a);
    expect(hashPrompt('s', [{ content: 'y' }])).not.toBe(a);
  });
});
