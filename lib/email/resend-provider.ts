import type { EmailProvider, EmailSendInput, EmailSendResult } from "./types";

export class ResendProvider implements EmailProvider {
  constructor(_apiKey: string, _from: string) {}
  async send(_input: EmailSendInput): Promise<EmailSendResult> {
    return { status: "failed", reason: "not implemented" };
  }
}
