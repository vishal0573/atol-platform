import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { MeDevicesController, UserSessionsController } from './sessions.controller';
import { SessionsService } from './sessions.service';

@Global()
@Module({
  imports: [AuthModule],
  controllers: [MeDevicesController, UserSessionsController],
  providers: [SessionsService],
  exports: [SessionsService],
})
export class SessionsModule {}
