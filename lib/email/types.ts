export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

export interface EmailSendInput {
  to: string;
  subject: string;
  message?: string;
  pageImages: Buffer[];
  attachment: EmailAttachment;
}

export interface EmailSendResult {
  status: "success" | "failed";
  reason?: string;
}

export interface EmailProvider {
  send(input: EmailSendInput): Promise<EmailSendResult>;
}
