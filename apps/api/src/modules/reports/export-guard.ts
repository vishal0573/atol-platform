import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import type { RedisService } from '../../common/redis/redis.service';
import { EXPORT_MAX_CONCURRENT } from '../registers/registers.service';

/** The register exports' counter: at most 3 exports running at a time per user. Returns the release function. */
export async function acquireExport(
  redis: RedisService,
  user: AuthUser,
): Promise<() => Promise<void>> {
  const key = `exports:running:${user.id}`;
  const n = await redis.cache.incr(key).catch(() => 1);
  await redis.cache.expire(key, 600).catch(() => undefined);
  if (n > EXPORT_MAX_CONCURRENT) {
    await redis.cache.decr(key).catch(() => undefined);
    throw new AppException('EXPORT_LIMIT_REACHED', { max: EXPORT_MAX_CONCURRENT });
  }
  return async () => {
    await redis.cache.decr(key).catch(() => undefined);
  };
}

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
