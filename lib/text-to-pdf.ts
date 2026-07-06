import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

const FONT_PATH = path.join(process.cwd(), "assets/fonts/NanumGothic.ttf");

const PAGE_WIDTH = 595.28; // A4 pt
const PAGE_HEIGHT = 841.89;
const MARGIN = 50;
const FONT_SIZE = 12;
const LINE_HEIGHT = 18;

function wrapLine(line: string, maxChars: number): string[] {
  if (line.length === 0) return [""];
  const out: string[] = [];
  for (let i = 0; i < line.length; i += maxChars) {
    out.push(line.slice(i, i + maxChars));
  }
  return out;
}

export async function textToPdf(text: string): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fontBytes = await readFile(FONT_PATH);
  // Re-wrap in a Uint8Array constructed in the current JS realm. In some test
  // environments (e.g. vitest's jsdom pool) Node's Buffer fails `instanceof
  // Uint8Array` checks against the realm's own Uint8Array, which breaks
  // pdf-lib's internal type validation.
  const font = await doc.embedFont(Uint8Array.from(fontBytes));

  const usableWidth = PAGE_WIDTH - MARGIN * 2;
  const maxChars = Math.floor(usableWidth / (FONT_SIZE * 0.6));
  const linesPerPage = Math.floor((PAGE_HEIGHT - MARGIN * 2) / LINE_HEIGHT);

  const rawLines = text.split("\n");
  const wrapped: string[] = [];
  for (const l of rawLines) wrapped.push(...wrapLine(l, Math.max(1, maxChars)));
  if (wrapped.length === 0) wrapped.push("");

  let page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;
  let lineOnPage = 0;

  for (const line of wrapped) {
    if (lineOnPage >= linesPerPage) {
      page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - MARGIN;
      lineOnPage = 0;
    }
    page.drawText(line, { x: MARGIN, y, size: FONT_SIZE, font, color: rgb(0, 0, 0) });
    y -= LINE_HEIGHT;
    lineOnPage += 1;
  }

  const bytes = await doc.save();
  return Buffer.from(bytes);
}
