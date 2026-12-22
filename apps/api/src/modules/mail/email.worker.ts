import { Injectable, Logger } from "@nestjs/common";
import { MailService } from "../mail/mail.service";

@Injectable()
export class EmailWorkerService {
  private readonly logger = new Logger(EmailWorkerService.name);

  constructor(private readonly mail: MailService) {}

  async handleWinnerAnnounced(data: { payload: { winners?: string[] } }): Promise<void> {
    this.logger.debug(`Email worker received winner announcement: ${JSON.stringify(data.payload)}`);
  }

  async handleVerification(data: { to: string; token: string }): Promise<void> {
    await this.mail.sendVerificationEmail(data.to, data.token);
  }
}