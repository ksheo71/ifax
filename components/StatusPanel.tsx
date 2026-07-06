"use client";
import type { FaxStatus } from "@/lib/fax/types";

export function StatusPanel({ status, reason }: { status: FaxStatus | null; reason?: string }) {
  if (!status) return null;
  const map: Record<FaxStatus, string> = {
    pending: "⏳ 대기 중...",
    sending: "⏳ 전송 중...",
    success: "✅ 전송 성공",
    failed: `❌ 전송 실패${reason ? ` — ${reason}` : ""}`,
  };
  return (
    <div style={{ marginTop: 16, padding: 12, borderRadius: 8, background: "#fff" }} role="status">
      {map[status]}
    </div>
  );
}
