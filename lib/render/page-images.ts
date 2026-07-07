import { pdf } from "pdf-to-img";

export class PageLimitError extends Error {}

export interface PageImageInput {
  kind: "pdf" | "image";
  bytes: Buffer;
}

// scale 2 ~= 144 DPI 상당. 메일 용량과 가독성의 절충.
export async function toPageImages(
  input: PageImageInput,
  maxPages: number
): Promise<Buffer[]> {
  if (input.kind === "image") return [input.bytes];

  const doc = await pdf(input.bytes, { scale: 2 });
  if (doc.length > maxPages) {
    throw new PageLimitError(`페이지 수 초과: ${doc.length} > ${maxPages}`);
  }
  const out: Buffer[] = [];
  for await (const page of doc) {
    out.push(page as Buffer);
  }
  return out;
}
