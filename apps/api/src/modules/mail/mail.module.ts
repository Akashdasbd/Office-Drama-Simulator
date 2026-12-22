import { Module } from "@nestjs/common";
import { MailService } from "./mail.service";
import { EmailWorkerService } from "./email.worker";

@Module({
  providers: [MailService, EmailWorkerService],
  exports: [MailService, EmailWorkerService],
})
export class MailModule {}