import { Param, ValidationPipe } from '@nestjs/common';
import { AppException } from '../exceptions/app.exception';
import { flattenValidationErrors } from '../exceptions/validation-errors';

const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  validateCustomDecorators: true,
  exceptionFactory: (errors) =>
    new AppException('VALIDATION_FAILED', undefined, { errors: flattenValidationErrors(errors) }),
});

/** Validates the whole `:pin` path parameter against a DTO (RFC 7807 422 with errors[]). */
export const PinParam = () => Param(pipe);
