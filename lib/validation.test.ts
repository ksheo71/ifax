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
  it("accepts a large file up to 100MB", () => {
    expect(validateFile({ type: "application/pdf", size: 100 * 1024 * 1024 })).toEqual({ ok: true });
  });
  it("rejects disallowed type", () => {
    expect(validateFile({ type: "text/plain", size: 1000 }).ok).toBe(false);
  });
  it("rejects oversize", () => {
    expect(validateFile({ type: "application/pdf", size: 101 * 1024 * 1024 }).ok).toBe(false);
  });
});

import {
  validateEmail,
  MAX_SUBJECT_LENGTH,
  MAX_MESSAGE_LENGTH,
  MAX_EMAIL_PAGES,
  MAX_EMAIL_ATTACHMENT_BYTES,
} from "./validation";

describe("validateEmail", () => {
  it("accepts a normal address", () => {
    expect(validateEmail("someone@example.com")).toEqual({ ok: true, value: "someone@example.com" });
  });
  it("trims surrounding whitespace", () => {
    expect(validateEmail("  a@b.co ")).toEqual({ ok: true, value: "a@b.co" });
  });
  it("rejects empty", () => {
    expect(validateEmail("").ok).toBe(false);
  });
  it("rejects missing @ or domain", () => {
    expect(validateEmail("nope").ok).toBe(false);
    expect(validateEmail("a@b").ok).toBe(false);
    expect(validateEmail("a b@c.com").ok).toBe(false);
  });
});

describe("email constants", () => {
  it("are the agreed limits", () => {
    expect(MAX_SUBJECT_LENGTH).toBe(200);
    expect(MAX_MESSAGE_LENGTH).toBe(2000);
    expect(MAX_EMAIL_PAGES).toBe(20);
    expect(MAX_EMAIL_ATTACHMENT_BYTES).toBe(100 * 1024 * 1024);
  });
});
