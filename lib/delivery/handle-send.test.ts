// @vitest-environment node
import { describe, it, expect } from "vitest";
import { handleSend } from "./handle-send";

function form(fields: Record<string, string>, file?: { name: string; type: string; bytes: Uint8Array }) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  if (file) fd.set("file", new File([file.bytes], file.name, { type: file.type }));
  return fd;
}

describe("handleSend — fax channel (regression)", () => {
  it("accepts text fax and returns jobId", async () => {
    const res = await handleSend(form({ channel: "fax", to: "02-1234-5678", mode: "text", text: "안녕" }));
    expect(res.status).toBe(201);
    expect((res.body as { jobId: string }).jobId).toBeTruthy();
  });
  it("rejects invalid fax number", async () => {
    const res = await handleSend(form({ channel: "fax", to: "abc", mode: "text", text: "hi" }));
    expect(res.status).toBe(400);
  });
});

describe("handleSend — email channel", () => {
  it("rejects invalid email", async () => {
    const res = await handleSend(form({ channel: "email", to: "nope", mode: "text", text: "hi" }));
    expect(res.status).toBe(400);
  });
  it("rejects empty text in email mode", async () => {
    const res = await handleSend(form({ channel: "email", to: "a@b.com", mode: "text", text: "" }));
    expect(res.status).toBe(400);
  });
  it("accepts email with text and returns jobId (mock provider)", async () => {
    const res = await handleSend(form({ channel: "email", to: "a@b.com", mode: "text", text: "안녕하세요 인라인" }));
    expect(res.status).toBe(201);
    expect((res.body as { jobId: string }).jobId).toBeTruthy();
  }, 30000);
  it("rejects an over-long subject", async () => {
    const res = await handleSend(form({ channel: "email", to: "a@b.com", mode: "text", text: "hi", subject: "x".repeat(201) }));
    expect(res.status).toBe(400);
  });
  it("returns 400 (not 500) for a malformed/corrupt PDF file", async () => {
    const res = await handleSend(
      form(
        { channel: "email", to: "a@b.com", mode: "file" },
        { name: "broken.pdf", type: "application/pdf", bytes: new TextEncoder().encode("not a pdf") }
      )
    );
    expect(res.status).toBe(400);
  });
});

describe("handleSend — unknown channel", () => {
  it("rejects unknown channel", async () => {
    const res = await handleSend(form({ channel: "carrier-pigeon", to: "x", mode: "text", text: "hi" }));
    expect(res.status).toBe(400);
  });
});
