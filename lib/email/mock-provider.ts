import type { EmailProvider, EmailSendInput, EmailSendResult } from "./types";

export class MockEmailProvider implements EmailProvider {
  private fail: boolean;
  constructor(opts: { fail?: boolean } = {}) {
    this.fail = opts.fail ?? false;
  }
  async send(_input: EmailSendInput): Promise<EmailSendResult> {
    if (this.fail) return { status: "failed", reason: "모의 발송 실패" };
    return { status: "success" };
  }
}
