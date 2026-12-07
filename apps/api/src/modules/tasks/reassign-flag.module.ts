import { Module } from '@nestjs/common';
import { ReassignFlagService } from './reassign-flag.service';

/** Tiny leaf module so org and sessions can flag open tasks without importing the task engine. */
@Module({ providers: [ReassignFlagService], exports: [ReassignFlagService] })
export class ReassignFlagModule {}
