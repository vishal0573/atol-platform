import { Param, ParseUUIDPipe } from '@nestjs/common';
import { AppException } from '../exceptions/app.exception';

const pipe = new ParseUUIDPipe({ exceptionFactory: () => new AppException('NOT_FOUND') });

/** `:id` path parameter that must be a UUID; anything else is a plain 404 (no enumeration hints). */
export const UuidParam = (name = 'id') => Param(name, pipe);
