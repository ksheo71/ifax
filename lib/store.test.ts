import { describe, it, expect } from "vitest";
import { createJob, getJob, updateJob } from "./store";

describe("store", () => {
  it("creates and retrieves a job", () => {
    createJob({ jobId: "j1", channel: "fax", to: "0212345678", status: "sending", createdAt: 1 });
    expect(getJob("j1")?.status).toBe("sending");
  });
  it("returns undefined for unknown job", () => {
    expect(getJob("nope")).toBeUndefined();
  });
  it("updates status and reason", () => {
    createJob({ jobId: "j2", channel: "fax", to: "0212345678", status: "sending", createdAt: 1 });
    updateJob("j2", { status: "failed", reason: "회선 오류" });
    expect(getJob("j2")).toMatchObject({ status: "failed", reason: "회선 오류" });
  });
});
