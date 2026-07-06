import { NextRequest, NextResponse } from "next/server";
import { validateFaxNumber, validateFile } from "@/lib/validation";
import { textToPdf } from "@/lib/text-to-pdf";
import { getFaxProvider } from "@/lib/fax";
import { createJob } from "@/lib/store";

export const runtime = "nodejs";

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
  createJob({ jobId, to: numberCheck.value, status: "sending", createdAt: Date.now() });
  return { status: 201, body: { jobId } };
}

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const { status, body } = await handleFaxPost(form);
    return NextResponse.json(body, { status });
  } catch (err) {
    return NextResponse.json(
      { error: "전송 처리 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
