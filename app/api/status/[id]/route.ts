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
  if (job.channel === "fax") {
    const s = await getFaxProvider().getStatus(id);
    return NextResponse.json({ status: s.status, reason: s.reason });
  }
  return NextResponse.json({ status: job.status, reason: job.reason });
}
