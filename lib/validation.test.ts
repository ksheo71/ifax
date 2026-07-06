import { describe, it, expect } from "vitest";
import { normalizeFaxNumber, validateFaxNumber, validateFile } from "./validation";

describe("normalizeFaxNumber", () => {
  it("strips hyphens and spaces", () => {
    expect(normalizeFaxNumber("02-1234-5678")).toBe("0212345678");
    expect(normalizeFaxNumber(" 031 123 4567 ")).toBe("0311234567");
  });
});

describe("validateFaxNumber", () => {
  it("accepts a valid domestic number", () => {
    expect(validateFaxNumber("02-1234-5678")).toEqual({ ok: true, value: "0212345678" });
  });
  it("rejects empty", () => {
    const r = validateFaxNumber("");
    expect(r.ok).toBe(false);
  });
  it("rejects too short", () => {
    expect(validateFaxNumber("123").ok).toBe(false);
  });
  it("rejects non-digit garbage", () => {
    expect(validateFaxNumber("abc-defg").ok).toBe(false);
  });
});

describe("validateFile", () => {
  it("accepts pdf under limit", () => {
    expect(validateFile({ type: "application/pdf", size: 1000 })).toEqual({ ok: true });
  });
  it("rejects disallowed type", () => {
    expect(validateFile({ type: "text/plain", size: 1000 }).ok).toBe(false);
  });
  it("rejects oversize", () => {
    expect(validateFile({ type: "application/pdf", size: 11 * 1024 * 1024 }).ok).toBe(false);
  });
});
