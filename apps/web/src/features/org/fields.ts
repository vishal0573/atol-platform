/** Props shared by the react-hook-form `field` object, narrowed so AntD controls type-check. */
export interface FieldLike {
  name: string;
  value: unknown;
  onChange: (...event: unknown[]) => void;
  onBlur: () => void;
}

/** For Input / TextArea / Radio.Group: always a string value. */
export const textProps = (f: FieldLike) => ({
  name: f.name,
  value: typeof f.value === 'string' ? f.value : '',
  onChange: f.onChange,
  onBlur: f.onBlur,
});

/** For Select: empty or null shows the placeholder. */
export const selectProps = (f: FieldLike) => ({
  value: typeof f.value === 'string' && f.value !== '' ? f.value : undefined,
  onChange: f.onChange,
  onBlur: f.onBlur,
});

/** For the id pickers (EmployeeSelect, LocationSelect): string id or null. */
export const idValue = (v: unknown): string | null =>
  typeof v === 'string' && v !== '' ? v : null;
