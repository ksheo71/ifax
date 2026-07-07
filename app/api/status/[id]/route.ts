import { NextResponse } from "next/server";
import { getFaxProvider } from "@/lib/fax";
import { getJob } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = getJob(id);
  if (!job) {
    return NextResponse.json({ error: "존재하지 않는 전송입니다." }, { status: 404 });
  }
  // 팩스 상태는 프로바이더가 최종 소스이므로, 스토어의 상태값("sending")은 의도적으로 갱신하지 않는다.
  if (job.channel === "fax") {
    const s = await getFaxProvider().getStatus(id);
    return NextResponse.json({ status: s.status, reason: s.reason });
  }
  return NextResponse.json({ status: job.status, reason: job.reason });
}
