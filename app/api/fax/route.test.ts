import { describe, it, expect } from "vitest";
import { handleFaxPost } from "@/lib/fax/handle-fax-post";

function formWith(fields: Record<string, string>, file?: { name: string; type: string; bytes: Uint8Array }) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  if (file) fd.set("file", new File([file.bytes], file.name, { type: file.type }));
  return fd;
}

describe("handleFaxPost", () => {
  it("rejects missing fax number", async () => {
    const res = await handleFaxPost(formWith({ mode: "text", text: "hi" }));
    expect(res.status).toBe(400);
  });

  it("rejects invalid fax number", async () => {
    const res = await handleFaxPost(formWith({ to: "abc", mode: "text", text: "hi" }));
    expect(res.status).toBe(400);
  });

  it("accepts text mode and returns jobId", async () => {
    const res = await handleFaxPost(formWith({ to: "02-1234-5678", mode: "text", text: "안녕" }));
    expect(res.status).toBe(201);
    expect((res.body as { jobId: string }).jobId).toBeTruthy();
  });

  it("rejects text mode with empty text", async () => {
    const res = await handleFaxPost(formWith({ to: "02-1234-5678", mode: "text", text: "" }));
    expect(res.status).toBe(400);
  });

  it("rejects text mode with text longer than 50000 characters", async () => {
    const res = await handleFaxPost(
      formWith({ to: "02-1234-5678", mode: "text", text: "가".repeat(50001) })
    );
    expect(res.status).toBe(400);
  });

  it("rejects file mode with disallowed type", async () => {
    const res = await handleFaxPost(
      formWith({ to: "02-1234-5678", mode: "file" }, { name: "a.txt", type: "text/plain", bytes: new Uint8Array([1, 2]) })
    );
    expect(res.status).toBe(400);
  });

  it("accepts file mode with pdf and returns jobId", async () => {
    const res = await handleFaxPost(
      formWith({ to: "02-1234-5678", mode: "file" }, { name: "a.pdf", type: "application/pdf", bytes: new Uint8Array([37, 80, 68, 70]) })
    );
    expect(res.status).toBe(201);
    expect((res.body as { jobId: string }).jobId).toBeTruthy();
  });
});
