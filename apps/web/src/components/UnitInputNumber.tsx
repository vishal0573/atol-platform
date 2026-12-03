import { InputNumber, Space, type InputNumberProps } from 'antd';

/** InputNumber with a unit label after it (replaces the deprecated `addonAfter`). Full width. */
export function UnitInputNumber({
  unit,
  style,
  ...props
}: InputNumberProps<number> & { unit?: string }) {
  const field = <InputNumber<number> {...props} style={{ width: '100%', ...style }} />;
  if (!unit) return field;
  return (
    <Space.Compact block>
      {field}
      <Space.Addon>{unit}</Space.Addon>
    </Space.Compact>
  );
}
