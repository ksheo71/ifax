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
        // Resend SDK expects camelCase `contentId`; it maps to the API's content_id
        // and marks the attachment inline so `cid:<id>` in the HTML renders in-body.
        contentId: im.cid,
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
      if (error) {
        console.error("[resend] send failed:", JSON.stringify(error), "from:", this.from, "to:", input.to);
        return { status: "failed", reason: error.message };
      }
      return { status: "success" };
    } catch (e) {
      console.error("[resend] send threw:", e, "from:", this.from, "to:", input.to);
      return { status: "failed", reason: e instanceof Error ? e.message : "이메일 발송 실패" };
    }
  }
}
