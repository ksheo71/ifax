"use client";
import { useEffect, useRef, useState } from "react";
import { FileDropzone } from "./FileDropzone";
import { StatusPanel } from "./StatusPanel";
import type { FaxStatus } from "@/lib/fax/types";

type Mode = "file" | "text";

export function FaxForm() {
  const [to, setTo] = useState("");
  const [mode, setMode] = useState<Mode>("file");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<FaxStatus | null>(null);
  const [reason, setReason] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function stopPolling() {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  }

  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  function poll(jobId: string) {
    stopPolling();
    pollRef.current = setInterval(async () => {
      const res = await fetch(`/api/fax/${jobId}`);
      if (!res.ok) return;
      const data: { status: FaxStatus; reason?: string } = await res.json();
      setStatus(data.status);
      setReason(data.reason);
      if (data.status === "success" || data.status === "failed") {
        stopPolling();
        setSending(false);
      }
    }, 1500);
  }

  async function onSubmit() {
    setError(null);
    if (to.replace(/\D/g, "").length < 8) { setError("올바른 팩스번호를 입력해주세요."); return; }
    if (mode === "file" && !file) { setError("보낼 파일을 선택해주세요."); return; }
    if (mode === "text" && text.trim().length === 0) { setError("보낼 텍스트를 입력해주세요."); return; }

    const fd = new FormData();
    fd.set("to", to);
    fd.set("mode", mode);
    if (mode === "file" && file) fd.set("file", file);
    if (mode === "text") fd.set("text", text);

    setSending(true);
    setStatus("sending");
    setReason(undefined);
    try {
      const res = await fetch("/api/fax", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "전송에 실패했습니다."); setSending(false); setStatus(null); return; }
      poll(data.jobId);
    } catch {
      setError("네트워크 오류가 발생했습니다."); setSending(false); setStatus(null);
    }
  }

  return (
    <div style={{ maxWidth: 480, margin: "40px auto", padding: 24 }}>
      <h1 style={{ fontSize: 22 }}>📠 인터넷 팩스 보내기</h1>

      <input
        placeholder="받는 팩스번호"
        value={to}
        onChange={(e) => setTo(e.target.value)}
        style={{ width: "100%", padding: 10, marginTop: 16, borderRadius: 8, border: "1px solid #c9ced6" }}
      />

      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button type="button" onClick={() => setMode("file")} aria-pressed={mode === "file"}
          style={{ flex: 1, padding: 8, background: mode === "file" ? "#2563eb" : "#e5e7eb", color: mode === "file" ? "#fff" : "#000", border: "none", borderRadius: 8 }}>파일</button>
        <button type="button" onClick={() => setMode("text")} aria-pressed={mode === "text"}
          style={{ flex: 1, padding: 8, background: mode === "text" ? "#2563eb" : "#e5e7eb", color: mode === "text" ? "#fff" : "#000", border: "none", borderRadius: 8 }}>텍스트</button>
      </div>

      <div style={{ marginTop: 12 }}>
        {mode === "file" ? (
          <FileDropzone file={file} onFile={setFile} />
        ) : (
          <textarea placeholder="보낼 내용을 입력하세요" value={text} onChange={(e) => setText(e.target.value)}
            rows={8} style={{ width: "100%", padding: 10, borderRadius: 8, border: "1px solid #c9ced6" }} />
        )}
      </div>

      {error && <div style={{ color: "#dc2626", marginTop: 12 }} role="alert">{error}</div>}

      <button type="button" onClick={onSubmit} disabled={sending}
        style={{ width: "100%", padding: 12, marginTop: 16, background: sending ? "#9ca3af" : "#111827", color: "#fff", border: "none", borderRadius: 8, cursor: sending ? "default" : "pointer" }}>
        {sending ? "전송 중..." : "팩스 보내기"}
      </button>

      <StatusPanel status={status} reason={reason} />
    </div>
  );
}
