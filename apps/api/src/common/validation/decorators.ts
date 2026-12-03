import { Transform } from 'class-transformer';
import { registerDecorator, ValidationOptions } from 'class-validator';
import { isPin, normalizeGstin, normalizeMobile, normalizePhone } from './indian-formats';

/** Trims strings (and collapses inner whitespace when `collapse`). Non-strings pass through. */
export const Trim = (collapse = false) =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? (collapse ? value.replace(/\s+/g, ' ') : value).trim() : value,
  );

export const Upper = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  );

function make(name: string, test: (v: unknown) => boolean, options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name,
      target: object.constructor,
      propertyName,
      options,
      validator: { validate: test },
    });
}

/** Indian mobile (libphonenumber-js); constraint name `isIndianMobile` maps to field code INVALID_MOBILE. */
export const IsIndianMobile = (o?: ValidationOptions) =>
  make('isIndianMobile', (v) => typeof v === 'string' && normalizeMobile(v) !== null, o);

/** Mobile or STD landline. */
export const IsIndianPhone = (o?: ValidationOptions) =>
  make('isIndianPhone', (v) => typeof v === 'string' && normalizePhone(v) !== null, o);

/** GSTIN with checksum (gstin-utils). */
export const IsGstin = (o?: ValidationOptions) =>
  make('isGstin', (v) => typeof v === 'string' && normalizeGstin(v) !== null, o);

/** 6-digit PIN, first digit 1-9. */
export const IsPin = (o?: ValidationOptions) => make('isPin', isPin, o);

/** 'HH:mm' */
export const IsHm = (o?: ValidationOptions) =>
  make('isHm', (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v), o);
