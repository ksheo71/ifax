import { NextRequest, NextResponse } from "next/server";
import { handleSend } from "@/lib/delivery/handle-send";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const { status, body } = await handleSend(form);
    return NextResponse.json(body, { status });
  } catch (err) {
    console.error("send POST failed:", err);
    return NextResponse.json({ error: "전송 처리 중 오류가 발생했습니다." }, { status: 500 });
  }
}
