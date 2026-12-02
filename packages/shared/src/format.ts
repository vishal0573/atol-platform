// Indian number and currency formatting (CLAUDE.md: ₹1,25,000). Money is stored as integer paise.

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});
const inrFormatterPaise = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const numberFormatter = new Intl.NumberFormat('en-IN');

/** Format paise as rupees, e.g. 12500000 -> "₹1,25,000". */
export function formatInr(paise: number, opts: { showPaise?: boolean } = {}): string {
  const rupees = paise / 100;
  return (opts.showPaise ? inrFormatterPaise : inrFormatter).format(rupees);
}

/** Indian digit grouping without currency, e.g. 125000 -> "1,25,000". */
export function formatIndianNumber(value: number): string {
  return numberFormatter.format(value);
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  return paise / 100;
}
