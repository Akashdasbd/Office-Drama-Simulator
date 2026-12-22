import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AppLogger } from "../../common/logging/logger.service";

@Injectable()
export class MailService {
  constructor(
    private readonly logger: AppLogger,
    private readonly config: ConfigService,
  ) {}

  async sendVerificationEmail(to: string, token: string): Promise<void> {
    const webUrl = this.config.get<string>("WEB_URL", "http://localhost:3000");
    this.deliver("verify-email", to, `${webUrl}/verify-email?token=${encodeURIComponent(token)}`);
  }

  async sendPasswordResetEmail(to: string, token: string): Promise<void> {
    const webUrl = this.config.get<string>("WEB_URL", "http://localhost:3000");
    this.deliver("reset-password", to, `${webUrl}/reset-password?token=${encodeURIComponent(token)}`);
  }

  private deliver(kind: string, to: string, link: string): void {
    if (this.config.get<string>("MAIL_TRANSPORT", "log") === "smtp") {
      this.logger.warn(`SMTP mail transport is not configured yet; ${kind} email for ${to} was not delivered.`);
      return;
    }

    this.logger.debug(`[mail:${kind}] to=${to} link=${link}`);
  }
}
