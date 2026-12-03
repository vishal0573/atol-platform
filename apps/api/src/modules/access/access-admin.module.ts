import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AccessController } from './access.controller';
import { RolesService } from './roles.service';

/** Role, permission and user-role administration (M12). The sessions routes live in SessionsModule. */
@Module({
  imports: [AuthModule],
  controllers: [AccessController],
  providers: [RolesService],
  exports: [RolesService],
})
export class AccessAdminModule {}
