// @vitest-environment node
import { describe, it, expect } from "vitest";
import { PDFDocument } from "pdf-lib";
import { toPageImages, PageLimitError } from "./page-images";

async function makePdf(pages: number): Promise<Buffer> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage([300, 400]);
    p.drawText(`page ${i + 1}`, { x: 20, y: 360, size: 20 });
  }
  return Buffer.from(await doc.save());
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

describe("toPageImages", () => {
  it("renders each PDF page to a PNG buffer", async () => {
    const pdf = await makePdf(2);
    const imgs = await toPageImages({ kind: "pdf", bytes: pdf }, 20);
    expect(imgs).toHaveLength(2);
    for (const img of imgs) {
      expect(img.length).toBeGreaterThan(100);
      expect(img.subarray(0, 4).equals(PNG_SIG)).toBe(true);
    }
  }, 30000);

  it("passes an image input straight through as one page", async () => {
    const fake = Buffer.from([1, 2, 3, 4]);
    const imgs = await toPageImages({ kind: "image", bytes: fake }, 20);
    expect(imgs).toEqual([fake]);
  });

  it("throws PageLimitError when the PDF exceeds maxPages", async () => {
    const pdf = await makePdf(3);
    await expect(toPageImages({ kind: "pdf", bytes: pdf }, 2)).rejects.toBeInstanceOf(PageLimitError);
  }, 30000);
});
