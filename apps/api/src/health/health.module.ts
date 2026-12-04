import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { VersionController } from './version.controller';
import { HealthController, RedisHealthIndicator } from './health.controller';

@Module({
  imports: [TerminusModule],
  controllers: [HealthController, VersionController],
  providers: [RedisHealthIndicator],
})
export class HealthModule {}
