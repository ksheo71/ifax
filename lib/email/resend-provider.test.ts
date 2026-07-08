import { describe, it, expect, vi, beforeEach } from "vitest";

const sendMock = vi.fn();
vi.mock("resend", () => ({
  Resend: vi.fn().mockImplementation(() => ({ emails: { send: sendMock } })),
}));

import { ResendProvider } from "./resend-provider";
import type { EmailSendInput } from "./types";

const input: EmailSendInput = {
  to: "a@b.com",
  subject: "제목",
  message: "메모",
  pageImages: [Buffer.from("p1"), Buffer.from("p2")],
  attachment: { filename: "d.pdf", content: Buffer.from("orig"), contentType: "application/pdf" },
};

beforeEach(() => {
  sendMock.mockReset();
  // failure paths log via console.error; keep test output pristine
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("ResendProvider", () => {
  it("sends with inline images (content_id) + original attachment and returns success", async () => {
    sendMock.mockResolvedValueOnce({ data: { id: "e1" }, error: null });
    const r = await new ResendProvider("key", "fax@ifax.myazit.kr").send(input);
    expect(r.status).toBe("success");
    const arg = sendMock.mock.calls[0][0];
    expect(arg.from).toBe("fax@ifax.myazit.kr");
    expect(arg.to).toBe("a@b.com");
    expect(arg.subject).toBe("제목");
    // 2 inline + 1 original
    expect(arg.attachments).toHaveLength(3);
    expect(arg.attachments[0].content_id).toBe("page-1");
    expect(arg.attachments[1].content_id).toBe("page-2");
    expect(arg.attachments[2].content_id).toBeUndefined();
    expect(arg.attachments[2].filename).toBe("d.pdf");
  });

  it("returns failed when Resend responds with an error", async () => {
    sendMock.mockResolvedValueOnce({ data: null, error: { message: "bad address" } });
    const r = await new ResendProvider("key", "from@x.com").send(input);
    expect(r.status).toBe("failed");
    expect(r.reason).toContain("bad address");
  });

  it("returns failed when the SDK throws", async () => {
    sendMock.mockRejectedValueOnce(new Error("network"));
    const r = await new ResendProvider("key", "from@x.com").send(input);
    expect(r.status).toBe("failed");
  });
});
