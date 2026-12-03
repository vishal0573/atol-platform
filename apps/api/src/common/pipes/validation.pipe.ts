import { ValidationPipe } from '@nestjs/common';
import { AppException } from '../exceptions/app.exception';
import { flattenValidationErrors } from '../exceptions/validation-errors';

/** Global pipe (doc 03 section 4): unknown fields rejected, explicit @Type conversion only. */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
    stopAtFirstError: false,
    exceptionFactory: (errors) =>
      new AppException('VALIDATION_FAILED', undefined, { errors: flattenValidationErrors(errors) }),
  });
}
