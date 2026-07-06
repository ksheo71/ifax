import { describe, it, expect, afterEach } from "vitest";
import { getFaxProvider } from "./index";
import { MockProvider } from "./mock-provider";

afterEach(() => { delete process.env.FAX_PROVIDER; });

describe("getFaxProvider", () => {
  it("defaults to MockProvider", () => {
    expect(getFaxProvider()).toBeInstanceOf(MockProvider);
  });
  it("returns MockProvider for FAX_PROVIDER=mock", () => {
    process.env.FAX_PROVIDER = "mock";
    expect(getFaxProvider()).toBeInstanceOf(MockProvider);
  });
  it("returns the same singleton instance", () => {
    expect(getFaxProvider()).toBe(getFaxProvider());
  });
  it("throws on unknown provider", () => {
    process.env.FAX_PROVIDER = "unknown-x";
    expect(() => getFaxProvider()).toThrow();
  });
});
