export const MAX_FILE_BYTES = 100 * 1024 * 1024;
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
    return { ok: false, error: "파일 용량은 최대 100MB까지 가능합니다." };
  }
  return { ok: true };
}

export const MAX_SUBJECT_LENGTH = 200;
export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_EMAIL_PAGES = 20;
export const MAX_EMAIL_ATTACHMENT_BYTES = 100 * 1024 * 1024;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(
  raw: string
): { ok: true; value: string } | { ok: false; error: string } {
  const value = raw.trim();
  if (value.length === 0) return { ok: false, error: "받는 사람 이메일을 입력해주세요." };
  if (!EMAIL_RE.test(value)) return { ok: false, error: "올바른 이메일 주소가 아닙니다." };
  return { ok: true, value };
}
