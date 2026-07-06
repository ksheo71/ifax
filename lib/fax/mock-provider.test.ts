import { describe, it, expect } from "vitest";
import { MockProvider } from "./mock-provider";

const pdf = Buffer.from("%PDF-1.4 fake");

describe("MockProvider", () => {
  it("send returns a jobId and starts as sending", async () => {
    const p = new MockProvider({ delayMs: 10000, failRate: 0 });
    const { jobId } = await p.send({ to: "0212345678", file: pdf, filename: "a.pdf" });
    expect(jobId).toBeTruthy();
    expect((await p.getStatus(jobId)).status).toBe("sending");
  });

  it("transitions to success after delay when failRate=0", async () => {
    const p = new MockProvider({ delayMs: 5, failRate: 0 });
    const { jobId } = await p.send({ to: "0212345678", file: pdf, filename: "a.pdf" });
    await new Promise((r) => setTimeout(r, 20));
    expect((await p.getStatus(jobId)).status).toBe("success");
  });

  it("transitions to failed with reason when failRate=1", async () => {
    const p = new MockProvider({ delayMs: 5, failRate: 1 });
    const { jobId } = await p.send({ to: "0212345678", file: pdf, filename: "a.pdf" });
    await new Promise((r) => setTimeout(r, 20));
    const s = await p.getStatus(jobId);
    expect(s.status).toBe("failed");
    expect(s.reason).toBeTruthy();
  });

  it("unknown jobId returns failed", async () => {
    const p = new MockProvider();
    expect((await p.getStatus("nope")).status).toBe("failed");
  });
});
