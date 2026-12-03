import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { AuditService } from '../audit/audit.service';
import type { AuthUser } from '../auth-user';
import { AppException } from '../exceptions/app.exception';
import type { FieldGroupCode } from './field-groups';
import { effectiveFieldGroups } from './field-groups';
import { maskConfidential } from './mask';

/** Global response serializer (doc 06 section 3.3): strips confidential groups the caller does not hold. */
@Injectable()
export class FieldMaskInterceptor implements NestInterceptor {
  private readonly logger = new Logger(FieldMaskInterceptor.name);

  constructor(private readonly audit: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    // No principal (public route) = no groups: the strictest view.
    const groups: ReadonlySet<string> = req.user ? effectiveFieldGroups(req.user) : new Set();

    return next.handle().pipe(
      mergeMap(async (body: unknown) => {
        const { value, read } = maskConfidential(body, groups);
        // one READ_CONFIDENTIAL row per request per group (doc 06 s3.3 point 7)
        for (const group of read) {
          if (group === 'vendor_rate') continue; // derived from permissions, not a stored confidential group
          await this.audit
            .record({
              action: 'READ_CONFIDENTIAL',
              entity: 'Response',
              after: { group, method: req.method, path: req.path },
            })
            .catch((err: unknown) =>
              this.logger.warn(`READ_CONFIDENTIAL audit failed: ${String(err)}`),
            );
        }
        return value;
      }),
    );
  }
}

/** Guard for writes/sort/filter on a confidential field: throws 403 FIELD_NOT_ALLOWED without the group. */
export function assertFieldGroup(user: AuthUser, group: FieldGroupCode, field?: string): void {
  if (!user.fieldGroups.has(group)) {
    throw new AppException('FIELD_NOT_ALLOWED', undefined, {
      errors: field ? [{ field, code: 'UNKNOWN_FIELD' }] : undefined,
    });
  }
}
