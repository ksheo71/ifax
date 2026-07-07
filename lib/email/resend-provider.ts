import { Resend } from "resend";
import { composeEmail } from "./compose";
import type { EmailProvider, EmailSendInput, EmailSendResult } from "./types";

export class ResendProvider implements EmailProvider {
  private client: Resend;
  private from: string;

  constructor(apiKey: string, from: string) {
    this.client = new Resend(apiKey);
    this.from = from;
  }

  async send(input: EmailSendInput): Promise<EmailSendResult> {
    const { html, inlineImages } = composeEmail(input.pageImages, input.message);
    const attachments = [
      ...inlineImages.map((im) => ({
        filename: im.filename,
        content: im.content,
        content_id: im.cid,
      })),
      {
        filename: input.attachment.filename,
        content: input.attachment.content,
      },
    ];

    try {
      const { error } = await this.client.emails.send({
        from: this.from,
        to: input.to,
        subject: input.subject,
        html,
        attachments,
      });
      if (error) return { status: "failed", reason: error.message };
      return { status: "success" };
    } catch (e) {
      return { status: "failed", reason: e instanceof Error ? e.message : "이메일 발송 실패" };
    }
  }
}
