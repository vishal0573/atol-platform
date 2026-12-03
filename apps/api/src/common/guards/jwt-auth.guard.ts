import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { ClsService } from 'nestjs-cls';
import { firstValueFrom, isObservable } from 'rxjs';
import { AppException } from '../exceptions/app.exception';
import { IS_PUBLIC_KEY } from '../decorators/auth.decorators';
import type { AuthUser } from '../auth-user';

/** Global access-token guard. `@Public()` routes skip it. Also publishes the actor to CLS for auditing. */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(
    private readonly reflector: Reflector,
    private readonly cls: ClsService,
  ) {
    super();
  }

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const result = super.canActivate(context);
    const ok = isObservable(result) ? await firstValueFrom(result) : await result;
    if (ok) {
      const user = context.switchToHttp().getRequest().user as AuthUser;
      this.cls.set('actor', {
        id: user.id,
        role: user.roles[0],
        branchId: user.scope.branchIds.length === 1 ? user.scope.branchIds[0] : undefined,
      });
    }
    return ok;
  }

  override handleRequest<T>(err: unknown, user: T, info: { name?: string } | undefined): T {
    if (err instanceof AppException) throw err;
    if (err || !user) {
      if (info?.name === 'TokenExpiredError') throw new AppException('TOKEN_EXPIRED');
      throw new AppException('UNAUTHENTICATED');
    }
    return user;
  }
}
