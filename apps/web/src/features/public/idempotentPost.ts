import type { AxiosRequestConfig } from 'axios';

/** Request config carrying the Idempotency-Key header (the staff client's helper pulls in the session store). */
export const withKey = (key: string): AxiosRequestConfig => ({
  headers: { 'Idempotency-Key': key },
});
