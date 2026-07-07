import { describe, it, expect, afterEach } from "vitest";
import { getEmailProvider } from "./index";
import { MockEmailProvider } from "./mock-provider";

afterEach(() => {
  delete process.env.EMAIL_PROVIDER;
  const g = globalThis as unknown as { __mockEmailProvider?: unknown };
  delete g.__mockEmailProvider;
});

describe("getEmailProvider", () => {
  it("defaults to MockEmailProvider", () => {
    expect(getEmailProvider()).toBeInstanceOf(MockEmailProvider);
  });
  it("returns the same mock singleton", () => {
    expect(getEmailProvider()).toBe(getEmailProvider());
  });
  it("throws on unknown provider", () => {
    process.env.EMAIL_PROVIDER = "nope";
    expect(() => getEmailProvider()).toThrow();
  });
});
