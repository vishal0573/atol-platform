import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import type { Env } from '../../config/env.schema';
import { AccessService } from './access.service';
import { AuthController, MeController } from './auth.controller';
import { VendorAppStatusService } from './vendor-app-status.service';
import { AuthService } from './auth.service';
import { JwtStrategy, jwtKeyMaterial } from './jwt.strategy';
import { MeService } from './me.service';
import { OtpService } from './otp.service';
import { PasswordResetService } from './password-reset.service';
import { PasswordService } from './password.service';
import { overlayVersion } from '../../config/config-overlay';
import { createSmsSender, ReloadingSmsSender, SmsSender } from './sms-sender';
import { TokenService } from './token.service';

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const keys = jwtKeyMaterial(config);
        return {
          privateKey: keys.algorithm === 'RS256' ? keys.signKey : undefined,
          publicKey: keys.algorithm === 'RS256' ? keys.verifyKey : undefined,
          secret: keys.algorithm === 'HS256' ? keys.signKey : undefined,
          signOptions: {
            algorithm: keys.algorithm,
            keyid: config.get('JWT_KEY_ID', { infer: true }),
          },
        };
      },
    }),
  ],
  controllers: [AuthController, MeController],
  providers: [
    AuthService,
    VendorAppStatusService,
    OtpService,
    PasswordResetService,
    TokenService,
    AccessService,
    PasswordService,
    MeService,
    JwtStrategy,
    {
      provide: SmsSender,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new ReloadingSmsSender(
          () =>
            createSmsSender({
              NODE_ENV: config.get('NODE_ENV', { infer: true }),
              SMS_ENABLED: config.get('SMS_ENABLED', { infer: true }),
              MSG91_BASE_URL: config.get('MSG91_BASE_URL', { infer: true }),
              MSG91_AUTH_KEY: config.get('MSG91_AUTH_KEY', { infer: true }),
              MSG91_SENDER_ID: config.get('MSG91_SENDER_ID', { infer: true }),
              MSG91_TEMPLATE_OTP_ID: config.get('MSG91_TEMPLATE_OTP_ID', { infer: true }),
              MSG91_HTTP_TIMEOUT_MS: config.get('MSG91_HTTP_TIMEOUT_MS', { infer: true }),
            }),
          overlayVersion,
        ),
    },
  ],
  exports: [AuthService, AccessService, PasswordService, JwtModule, VendorAppStatusService],
})
export class AuthModule {}
