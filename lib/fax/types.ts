export type FaxStatus = "pending" | "sending" | "success" | "failed";

export interface FaxSendInput {
  to: string;
  file: Buffer;
  filename: string;
}

export interface FaxSendResult {
  jobId: string;
}

export interface FaxStatusResult {
  status: FaxStatus;
  reason?: string;
}

export interface FaxProvider {
  send(input: FaxSendInput): Promise<FaxSendResult>;
  getStatus(jobId: string): Promise<FaxStatusResult>;
}

export type Channel = "fax" | "email";

export interface DeliveryJob {
  jobId: string;
  channel: Channel;
  to: string;
  status: FaxStatus;
  reason?: string;
  createdAt: number;
}
