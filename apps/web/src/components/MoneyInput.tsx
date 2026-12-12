import { InputNumber, type InputNumberProps } from 'antd';

/** Group the integer part Indian style: 125000 -> "1,25,000"; keeps what is typed after the point. */
export function groupIndian(raw: string): string {
  const [int = '', dec] = raw.split('.');
  const clean = int.replace(/\D/g, '');
  const grouped =
    clean.length > 3
      ? `${clean.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${clean.slice(-3)}`
      : clean;
  return dec === undefined ? grouped : `${grouped}.${dec.replace(/\D/g, '')}`;
}

export const parseIndian = (raw: string | undefined): number =>
  Number((raw ?? '').replace(/[^\d.]/g, '')) as number;

export type MoneyInputProps = Omit<
  InputNumberProps<number>,
  'prefix' | 'addonBefore' | 'addonAfter'
>;

/**
 * Rupee amount input: ₹ prefix, Indian grouping (₹1,25,000), decimal keypad, min 0.
 * It keeps the unit of the field it replaces: pass `precision={0}` for whole rupees (default),
 * `precision={2}` for rupees with paise. It never converts units.
 */
export function MoneyInput({ style, ...props }: MoneyInputProps) {
  return (
    <InputNumber<number>
      min={0}
      precision={0}
      inputMode="decimal"
      {...props}
      prefix={'₹'}
      formatter={(v) => (v === undefined || v === null ? '' : groupIndian(String(v)))}
      parser={parseIndian}
      style={{ width: '100%', ...style }}
    />
  );
}
