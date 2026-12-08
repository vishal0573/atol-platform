import { Module } from '@nestjs/common';
import { AiCoreModule } from '../ai/ai-core.module';
import { AuthModule } from '../auth/auth.module';
import { EnquiriesModule } from '../enquiries/enquiries.module';
import { EscalationModule } from '../escalation/escalation.module';
import { OrgModule } from '../org/org.module';
import { RequirementsModule } from '../requirements/requirements.module';
import { TasksModule } from '../tasks/tasks.module';
import { EmailAccess } from './email-access.service';
import { EmailAckService } from './email-ack.service';
import { EmailAccountsService } from './email-accounts.service';
import { EmailFileStore } from './email-file.store';
import { EmailIngestService } from './email-ingest.service';
import { EmailRepliesService } from './email-replies.service';
import { EmailReportService } from './email-report.service';
import { EmailSlaService } from './email-sla.service';
import { EmailSyncService } from './email-sync.service';
import { EmailThreadsService } from './email-threads.service';
import { EmailTriageService } from './email-triage.service';
import { EmailController } from './email.controller';
import { ImapSmtpProvider } from './providers/imap.provider';
import { MailProviders } from './providers/mail-providers';
import { ZohoMailProvider } from './providers/zoho.provider';
import { SecretBox } from './secret-box';

/**
 * M18 email management (ATOL-501 to 505): mailbox sync, threads and ownership, reply timers, replies, enquiry from email,
 * summary and scorecard. Jobs are driven by `EmailAiJobs` (AiModule) so this module never depends on the AI controllers.
 */
@Module({
  imports: [
    AiCoreModule,
    AuthModule,
    EnquiriesModule,
    EscalationModule,
    OrgModule,
    RequirementsModule,
    TasksModule,
  ],
  controllers: [EmailController],
  providers: [
    SecretBox,
    ZohoMailProvider,
    ImapSmtpProvider,
    MailProviders,
    EmailFileStore,
    EmailAccess,
    EmailAckService,
    EmailIngestService,
    EmailSlaService,
    EmailTriageService,
    EmailSyncService,
    EmailAccountsService,
    EmailThreadsService,
    EmailRepliesService,
    EmailReportService,
  ],
  exports: [
    EmailAccess,
    EmailSlaService,
    EmailSyncService,
    EmailTriageService,
    EmailReportService,
    EmailIngestService,
    MailProviders,
  ],
})
export class EmailModule {}
