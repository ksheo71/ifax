import { randomUUID } from "node:crypto";
import {
  validateFaxNumber,
  validateEmail,
  MAX_SUBJECT_LENGTH,
  MAX_MESSAGE_LENGTH,
  MAX_EMAIL_PAGES,
  MAX_EMAIL_ATTACHMENT_BYTES,
} from "@/lib/validation";
import { getFaxProvider } from "@/lib/fax";
import { getEmailProvider } from "@/lib/email";
import { createJob } from "@/lib/store";
import { readDocument } from "./read-document";
import { toPageImages, PageLimitError } from "@/lib/render/page-images";

type HandlerResult = { status: number; body: unknown };

export async function handleSend(form: FormData): Promise<HandlerResult> {
  const channel = String(form.get("channel") ?? "fax");
  if (channel === "fax") return handleFax(form);
  if (channel === "email") return handleEmail(form);
  return { status: 400, body: { error: "알 수 없는 전송 채널입니다." } };
}

async function handleFax(form: FormData): Promise<HandlerResult> {
  const numberCheck = validateFaxNumber(String(form.get("to") ?? ""));
  if (!numberCheck.ok) return { status: 400, body: { error: numberCheck.error } };

  const doc = await readDocument(form);
  if (!doc.ok) return { status: doc.status, body: { error: doc.error } };

  const provider = getFaxProvider();
  const { jobId } = await provider.send({ to: numberCheck.value, file: doc.buf, filename: doc.filename });
  createJob({ jobId, channel: "fax", to: numberCheck.value, status: "sending", createdAt: Date.now() });
  return { status: 201, body: { jobId } };
}

async function handleEmail(form: FormData): Promise<HandlerResult> {
  const emailCheck = validateEmail(String(form.get("to") ?? ""));
  if (!emailCheck.ok) return { status: 400, body: { error: emailCheck.error } };

  const subjectRaw = String(form.get("subject") ?? "").trim();
  const message = String(form.get("message") ?? "").trim();
  if (subjectRaw.length > MAX_SUBJECT_LENGTH) return { status: 400, body: { error: "제목이 너무 깁니다." } };
  if (message.length > MAX_MESSAGE_LENGTH) return { status: 400, body: { error: "메시지가 너무 깁니다." } };
  const subject = subjectRaw.length > 0 ? subjectRaw : "문서가 도착했습니다";

  const doc = await readDocument(form);
  if (!doc.ok) return { status: doc.status, body: { error: doc.error } };
  if (doc.buf.length > MAX_EMAIL_ATTACHMENT_BYTES) {
    return { status: 400, body: { error: "첨부 용량이 너무 큽니다." } };
  }

  let pageImages: Buffer[];
  try {
    pageImages = await toPageImages({ kind: doc.kind, bytes: doc.buf }, MAX_EMAIL_PAGES);
  } catch (e) {
    if (e instanceof PageLimitError) {
      return { status: 400, body: { error: `문서가 너무 깁니다. 최대 ${MAX_EMAIL_PAGES}페이지까지 보낼 수 있습니다.` } };
    }
    return { status: 400, body: { error: "문서를 읽을 수 없습니다. 파일이 손상되었는지 확인해주세요." } };
  }

  const provider = getEmailProvider();
  const result = await provider.send({
    to: emailCheck.value,
    subject,
    message: message.length > 0 ? message : undefined,
    pageImages,
    attachment: { filename: doc.filename, content: doc.buf, contentType: doc.contentType },
  });

  const jobId = `email-${randomUUID()}`;
  createJob({
    jobId,
    channel: "email",
    to: emailCheck.value,
    status: result.status,
    reason: result.reason,
    createdAt: Date.now(),
  });
  return { status: 201, body: { jobId } };
}
