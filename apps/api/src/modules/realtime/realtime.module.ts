import { Global, Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LiveGateway } from './live.gateway';
import { RealtimeAuthService } from './realtime-auth.service';
import { RealtimeService } from './realtime.service';
import { RoomPolicy } from './room-policy.service';

@Global()
@Module({
  imports: [AuthModule],
  providers: [LiveGateway, RealtimeAuthService, RoomPolicy, RealtimeService],
  exports: [RealtimeService],
})
export class RealtimeModule {}
