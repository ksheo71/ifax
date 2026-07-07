import { describe, it, expect } from "vitest";
import { MockEmailProvider } from "./mock-provider";
import type { EmailSendInput } from "./types";

const input: EmailSendInput = {
  to: "a@b.com",
  subject: "제목",
  pageImages: [Buffer.from("x")],
  attachment: { filename: "d.pdf", content: Buffer.from("y"), contentType: "application/pdf" },
};

describe("MockEmailProvider", () => {
  it("returns success by default", async () => {
    expect(await new MockEmailProvider().send(input)).toEqual({ status: "success" });
  });
  it("returns failed with reason when constructed to fail", async () => {
    const r = await new MockEmailProvider({ fail: true }).send(input);
    expect(r.status).toBe("failed");
    expect(r.reason).toBeTruthy();
  });
});
