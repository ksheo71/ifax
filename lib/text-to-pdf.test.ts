import { describe, it, expect } from "vitest";
import { textToPdf } from "./text-to-pdf";

describe("textToPdf", () => {
  it("produces a non-empty PDF buffer starting with %PDF", async () => {
    const buf = await textToPdf("안녕하세요, 팩스 테스트입니다.");
    expect(buf.length).toBeGreaterThan(1000);
    expect(buf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });

  it("handles long multi-line korean text without throwing", async () => {
    const long = Array.from({ length: 200 }, (_, i) => `${i}번째 줄 가나다라마바사`).join("\n");
    const buf = await textToPdf(long);
    expect(buf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });

  it("handles empty text", async () => {
    const buf = await textToPdf("");
    expect(buf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });
});
