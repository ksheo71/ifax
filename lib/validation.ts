export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_TEXT_LENGTH = 50000;
export const ALLOWED_MIME = ["application/pdf", "image/jpeg", "image/png"] as const;

export function normalizeFaxNumber(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function validateFaxNumber(
  raw: string
): { ok: true; value: string } | { ok: false; error: string } {
  const value = normalizeFaxNumber(raw);
  if (value.length === 0) return { ok: false, error: "팩스번호를 입력해주세요." };
  if (value.length < 8 || value.length > 12) {
    return { ok: false, error: "올바른 팩스번호 형식이 아닙니다." };
  }
  return { ok: true, value };
}

export function validateFile(
  file: { type: string; size: number }
): { ok: true } | { ok: false; error: string } {
  if (!(ALLOWED_MIME as readonly string[]).includes(file.type)) {
    return { ok: false, error: "PDF, JPG, PNG 파일만 보낼 수 있습니다." };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, error: "파일 용량은 최대 10MB까지 가능합니다." };
  }
  return { ok: true };
}
