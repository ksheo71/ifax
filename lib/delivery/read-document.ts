import { validateFile, MAX_TEXT_LENGTH } from "@/lib/validation";
import { textToPdf } from "@/lib/text-to-pdf";

export type DocKind = "pdf" | "image";
export type ReadDocResult =
  | { ok: true; buf: Buffer; filename: string; contentType: string; kind: DocKind }
  | { ok: false; status: number; error: string };

export async function readDocument(form: FormData): Promise<ReadDocResult> {
  const mode = String(form.get("mode") ?? "file");

  if (mode === "text") {
    const text = String(form.get("text") ?? "");
    if (text.trim().length === 0) return { ok: false, status: 400, error: "보낼 텍스트를 입력해주세요." };
    if (text.length > MAX_TEXT_LENGTH) {
      return { ok: false, status: 400, error: "텍스트가 너무 깁니다. 5만 자 이내로 입력해주세요." };
    }
    const buf = await textToPdf(text);
    return { ok: true, buf, filename: "document.pdf", contentType: "application/pdf", kind: "pdf" };
  }

  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, status: 400, error: "보낼 파일을 선택해주세요." };
  const fileCheck = validateFile({ type: file.type, size: file.size });
  if (!fileCheck.ok) return { ok: false, status: 400, error: fileCheck.error };
  const buf = Buffer.from(await file.arrayBuffer());
  const kind: DocKind = file.type === "application/pdf" ? "pdf" : "image";
  return { ok: true, buf, filename: file.name, contentType: file.type, kind };
}
