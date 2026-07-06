import { NextResponse } from "next/server";
import { getFaxProvider } from "@/lib/fax";
import { getJob, updateJob } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const job = getJob(id);
  if (!job) {
    return NextResponse.json({ error: "존재하지 않는 전송입니다." }, { status: 404 });
  }
  const provider = getFaxProvider();
  const status = await provider.getStatus(id);
  updateJob(id, { status: status.status, reason: status.reason });
  return NextResponse.json({ status: status.status, reason: status.reason });
}
