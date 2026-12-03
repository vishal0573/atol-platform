import { SetMetadata } from '@nestjs/common';

export const IDEMPOTENCY_REQUIRED_KEY = 'atol:idempotency-required';
export const IDEMPOTENCY_SKIP_KEY = 'atol:idempotency-skip';

/** The route needs an `Idempotency-Key` header (400 IDEMPOTENCY_KEY_REQUIRED without it). doc 03 section 5. */
export const IdempotencyRequired = () => SetMetadata(IDEMPOTENCY_REQUIRED_KEY, true);

/** The route never stores responses (credentials/tokens in the body, e.g. login and refresh). */
export const SkipIdempotency = () => SetMetadata(IDEMPOTENCY_SKIP_KEY, true);
