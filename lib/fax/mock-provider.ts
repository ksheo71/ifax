import type {
  FaxProvider,
  FaxSendInput,
  FaxSendResult,
  FaxStatus,
  FaxStatusResult,
} from "./types";

interface MockOptions {
  delayMs?: number;
  failRate?: number;
  idSeq?: () => string;
}

export class MockProvider implements FaxProvider {
  private statuses = new Map<string, FaxStatusResult>();
  private counter = 0;
  private delayMs: number;
  private failRate: number;
  private idSeq?: () => string;

  constructor(opts: MockOptions = {}) {
    this.delayMs = opts.delayMs ?? 4000;
    this.failRate = opts.failRate ?? 0.1;
    this.idSeq = opts.idSeq;
  }

  private nextId(): string {
    if (this.idSeq) return this.idSeq();
    this.counter += 1;
    return `mock-${Date.now()}-${this.counter}`;
  }

  async send(_input: FaxSendInput): Promise<FaxSendResult> {
    const jobId = this.nextId();
    this.statuses.set(jobId, { status: "sending" });
    setTimeout(() => {
      const failed = Math.random() < this.failRate;
      const next: FaxStatus = failed ? "failed" : "success";
      this.statuses.set(jobId, {
        status: next,
        reason: failed ? "상대 팩스가 응답하지 않습니다." : undefined,
      });
    }, this.delayMs);
    return { jobId };
  }

  async getStatus(jobId: string): Promise<FaxStatusResult> {
    return this.statuses.get(jobId) ?? { status: "failed", reason: "알 수 없는 전송입니다." };
  }
}
