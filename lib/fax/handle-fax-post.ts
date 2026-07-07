import { validateFaxNumber, validateFile, MAX_TEXT_LENGTH } from "@/lib/validation";
import { textToPdf } from "@/lib/text-to-pdf";
import { getFaxProvider } from "@/lib/fax";
import { createJob } from "@/lib/store";

export async function handleFaxPost(
  form: FormData
): Promise<{ status: number; body: unknown }> {
  const to = String(form.get("to") ?? "");
  const numberCheck = validateFaxNumber(to);
  if (!numberCheck.ok) return { status: 400, body: { error: numberCheck.error } };

  const mode = String(form.get("mode") ?? "file");
  let fileBuf: Buffer;
  let filename: string;

  if (mode === "text") {
    const text = String(form.get("text") ?? "");
    if (text.trim().length === 0) {
      return { status: 400, body: { error: "보낼 텍스트를 입력해주세요." } };
    }
    if (text.length > MAX_TEXT_LENGTH) {
      return { status: 400, body: { error: "텍스트가 너무 깁니다. 5만 자 이내로 입력해주세요." } };
    }
    fileBuf = await textToPdf(text);
    filename = "document.pdf";
  } else {
    const file = form.get("file");
    if (!(file instanceof File)) {
      return { status: 400, body: { error: "보낼 파일을 선택해주세요." } };
    }
    const fileCheck = validateFile({ type: file.type, size: file.size });
    if (!fileCheck.ok) return { status: 400, body: { error: fileCheck.error } };
    fileBuf = Buffer.from(await file.arrayBuffer());
    filename = file.name;
  }

  const provider = getFaxProvider();
  const { jobId } = await provider.send({ to: numberCheck.value, file: fileBuf, filename });
  createJob({ jobId, channel: "fax", to: numberCheck.value, status: "sending", createdAt: Date.now() });
  return { status: 201, body: { jobId } };
}
