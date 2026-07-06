import { NextRequest, NextResponse } from "next/server";
import { handleFaxPost } from "@/lib/fax/handle-fax-post";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const { status, body } = await handleFaxPost(form);
    return NextResponse.json(body, { status });
  } catch (err) {
    console.error("fax POST failed:", err);
    return NextResponse.json(
      { error: "전송 처리 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
