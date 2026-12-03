/** WhatsApp wants digits with country code and no plus ("919812345678"); bare Indian mobiles get 91. */
export function toWaNumber(address: string): string {
  const d = address.replace(/\D/g, '');
  if (d.length === 10) return `91${d}`;
  if (d.length === 11 && d.startsWith('0')) return `91${d.slice(1)}`;
  return d;
}
