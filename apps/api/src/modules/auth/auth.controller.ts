import { Body, Controller, Get, HttpCode, Patch, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import type { AuthUser } from '../../common/auth-user';
import {
  AllowPasswordChange,
  Authenticated,
  CurrentUser,
  Public,
} from '../../common/decorators/auth.decorators';
import { SkipIdempotency } from '../../common/idempotency/idempotency.decorators';
import type { Env } from '../../config/env.schema';
import { throttleLimits } from '../../config/throttle-limits';
import { AppException } from '../../common/exceptions/app.exception';
import { AuthResult, AuthService, ClientContext } from './auth.service';
import {
  ChangePasswordDto,
  LoginDto,
  LogoutDto,
  OtpRequestDto,
  OtpVerifyDto,
  PasswordForgotDto,
  PasswordResetDto,
  RefreshDto,
  UpdateMeDto,
} from './dto/auth.dto';
import { MeService } from './me.service';
import { OtpService } from './otp.service';
import { PasswordResetService } from './password-reset.service';
import {
  clearRefreshCookie,
  isWebClient,
  readRefreshCookie,
  setRefreshCookie,
} from './refresh-cookie';
import { TokenService } from './token.service';

const ctxOf = (req: Request): ClientContext => ({
  ip: req.ip,
  userAgent: req.headers['user-agent'],
});

@ApiTags('auth')
@SkipIdempotency() // responses carry credentials: never stored
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly otp: OtpService,
    private readonly reset: PasswordResetService,
    private readonly tokens: TokenService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private secureCookie(): boolean {
    const env = this.config.get('NODE_ENV', { infer: true });
    return env !== 'development' && env !== 'test';
  }

  /** Web clients get the refresh token as an httpOnly cookie only; everyone else keeps it in the body. */
  private deliver(
    req: Request,
    res: Response,
    result: AuthResult,
  ): AuthResult | Omit<AuthResult, 'refreshToken'> {
    if (!isWebClient(req)) return result;
    setRefreshCookie(
      res,
      result.refreshToken,
      this.tokens.refreshTtlMs(result.user.type),
      this.secureCookie(),
    );
    const { refreshToken: _omit, ...rest } = result;
    return rest;
  }

  @Post('login')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: () => throttleLimits.login, ttl: 60_000 } })
  @ApiOperation({ summary: 'Staff login with email or mobile and password' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.deliver(req, res, await this.auth.login(dto, ctxOf(req)));
  }

  @Post('otp/request')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  @ApiOperation({ summary: 'Partner OTP request (always 200; no account enumeration)' })
  otpRequest(@Body() dto: OtpRequestDto, @Req() req: Request) {
    return this.otp.request(dto, ctxOf(req));
  }

  @Post('otp/verify')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: () => throttleLimits.login, ttl: 60_000 } })
  @ApiOperation({ summary: 'Partner OTP verify; returns tokens (90-day refresh)' })
  otpVerify(@Body() dto: OtpVerifyDto, @Req() req: Request) {
    return this.otp.verify(dto, ctxOf(req));
  }

  @Post('password/forgot')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: () => throttleLimits.otpRequest, ttl: 600_000 } })
  @ApiOperation({
    summary: 'Staff password reset: send an OTP (always 200; no account enumeration)',
  })
  passwordForgot(@Body() dto: PasswordForgotDto, @Req() req: Request) {
    return this.reset.forgot(dto, ctxOf(req));
  }

  @Post('password/reset')
  @Public()
  @HttpCode(204)
  @Throttle({ default: { limit: () => throttleLimits.login, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Staff password reset: identifier + OTP + new password; ends all sessions',
  })
  async passwordReset(@Body() dto: PasswordResetDto, @Req() req: Request): Promise<void> {
    await this.reset.reset(dto, ctxOf(req));
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Rotate the refresh token; reuse revokes the whole family' })
  async refresh(
    @Body() dto: RefreshDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    // body wins over the cookie, so the mobile apps (body only) are unchanged
    const refreshToken = dto.refreshToken || readRefreshCookie(req);
    if (!refreshToken) throw new AppException('UNAUTHENTICATED');
    try {
      return this.deliver(req, res, await this.auth.refresh({ ...dto, refreshToken }, ctxOf(req)));
    } catch (e) {
      if (isWebClient(req)) clearRefreshCookie(res, this.secureCookie());
      throw e;
    }
  }

  @Post('logout')
  @Authenticated()
  @AllowPasswordChange()
  @ApiBearerAuth()
  @HttpCode(204)
  async logout(
    @CurrentUser() user: AuthUser,
    @Body() dto: LogoutDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<void> {
    await this.auth.logout(user, {
      ...dto,
      refreshToken: dto.refreshToken ?? readRefreshCookie(req),
    });
    clearRefreshCookie(res, this.secureCookie());
  }
}

@ApiTags('me')
@ApiBearerAuth()
@SkipIdempotency() // the body carries passwords: never stored
@Controller('me')
export class MeController {
  constructor(
    private readonly me: MeService,
    private readonly reset: PasswordResetService,
  ) {}

  @Post('password')
  @Authenticated()
  @AllowPasswordChange()
  @HttpCode(204)
  @ApiOperation({ summary: 'Change my password (current + new); other devices are signed out' })
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
  ): Promise<void> {
    await this.reset.change(user, dto);
  }

  @Get()
  @Authenticated()
  @AllowPasswordChange()
  @ApiOperation({ summary: 'Profile, roles, effective permissions, data scope, language' })
  get(@CurrentUser() user: AuthUser) {
    return this.me.get(user);
  }

  @Patch()
  @Authenticated()
  @ApiOperation({ summary: 'Change own language (en | hi); audited' })
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateMeDto) {
    return this.me.updateLanguage(user, dto.language);
  }
}
