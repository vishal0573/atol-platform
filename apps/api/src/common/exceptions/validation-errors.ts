import { getMetadataStorage, ValidationError } from 'class-validator';
import { RawFieldError } from './app.exception';

const CODE_BY_CONSTRAINT: Record<string, string> = {
  isNotEmpty: 'REQUIRED',
  isDefined: 'REQUIRED',
  arrayNotEmpty: 'REQUIRED',
  min: 'MIN',
  max: 'MAX',
  minLength: 'MIN_LENGTH',
  maxLength: 'MAX_LENGTH',
  arrayMinSize: 'MIN_LENGTH',
  arrayMaxSize: 'MAX_LENGTH',
  matches: 'PATTERN',
  isEnum: 'ENUM',
  isIn: 'ENUM',
  isIndianMobile: 'INVALID_MOBILE',
  isIndianPhone: 'INVALID_MOBILE',
  isGstin: 'INVALID_GSTIN',
  isPin: 'INVALID_PIN',
  isHm: 'INVALID_TIME',
  whitelistValidation: 'UNKNOWN_FIELD',
};

function isMissing(value: unknown): boolean {
  return value === undefined || value === null || value === '';
}

function constraintParams(
  error: ValidationError,
  name: string,
): Record<string, unknown> | undefined {
  const target = error.target?.constructor;
  if (!target) return undefined;
  try {
    const metas = getMetadataStorage().getTargetValidationMetadatas(
      target,
      undefined as never,
      false,
      false,
    );
    const meta = metas.find((m) => m.propertyName === error.property && m.name === name);
    const c = (meta?.constraints ?? []) as unknown[];
    switch (name) {
      case 'min':
        return { min: c[0] };
      case 'max':
        return { max: c[0] };
      case 'minLength':
      case 'arrayMinSize':
        return { min: c[0] };
      case 'maxLength':
      case 'arrayMaxSize':
        return { max: c[0] };
      case 'matches':
        return { pattern: String(c[0]) };
      case 'isIn':
        return { values: c[0] };
      case 'isEnum':
        return { values: Object.values((c[0] ?? {}) as object) };
      default:
        return undefined;
    }
  } catch {
    return undefined;
  }
}

/** Flattens class-validator errors into `{field, code, params}` using dotted/indexed paths. */
export function flattenValidationErrors(errors: ValidationError[], parent = ''): RawFieldError[] {
  const out: RawFieldError[] = [];
  for (const error of errors) {
    const path = /^\d+$/.test(error.property)
      ? `${parent}[${error.property}]`
      : parent
        ? `${parent}.${error.property}`
        : error.property;

    for (const name of Object.keys(error.constraints ?? {})) {
      let code = CODE_BY_CONSTRAINT[name] ?? 'INVALID_FORMAT';
      if (code !== 'UNKNOWN_FIELD' && isMissing(error.value)) code = 'REQUIRED';
      const params = code === 'REQUIRED' ? undefined : constraintParams(error, name);
      out.push({ field: path, code, ...(params ? { params } : {}) });
    }
    if (error.children?.length) out.push(...flattenValidationErrors(error.children, path));
  }
  return out;
}
