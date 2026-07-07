"use client";
import { useEffect, useRef, useState } from "react";
import { FileDropzone } from "./FileDropzone";
import { StatusPanel } from "./StatusPanel";
import type { FaxStatus } from "@/lib/fax/types";

type Channel = "fax" | "email";
type Mode = "file" | "text";

const inputStyle = { width: "100%", padding: 10, marginTop: 12, borderRadius: 8, border: "1px solid #c9ced6" } as const;

export function SendForm() {
  const [channel, setChannel] = useState<Channel>("fax");
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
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
  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  function poll(jobId: string) {
    stopPolling();
    pollRef.current = setInterval(async () => {
      const res = await fetch(`/api/status/${jobId}`);
      if (!res.ok) return;
      const data: { status: FaxStatus; reason?: string } = await res.json();
      setStatus(data.status);
      setReason(data.reason);
      if (data.status === "success" || data.status === "failed") { stopPolling(); setSending(false); }
    }, 1500);
  }

  function switchChannel(next: Channel) {
    if (next === channel) return;
    setChannel(next);
    setTo("");
    setError(null);
  }

  function validateRecipient(): string | null {
    if (channel === "fax") {
      if (to.replace(/\D/g, "").length < 8) return "올바른 팩스번호를 입력해주세요.";
    } else {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) return "올바른 이메일 주소를 입력해주세요.";
    }
    return null;
  }

  async function onSubmit() {
    setError(null);
    const recipientErr = validateRecipient();
    if (recipientErr) { setError(recipientErr); return; }
    if (mode === "file" && !file) { setError("보낼 파일을 선택해주세요."); return; }
    if (mode === "text" && text.trim().length === 0) { setError("보낼 텍스트를 입력해주세요."); return; }

    const fd = new FormData();
    fd.set("channel", channel);
    fd.set("to", to);
    fd.set("mode", mode);
    if (mode === "file" && file) fd.set("file", file);
    if (mode === "text") fd.set("text", text);
    if (channel === "email") { fd.set("subject", subject); fd.set("message", message); }

    setSending(true); setStatus("sending"); setReason(undefined);
    try {
      const res = await fetch("/api/send", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "전송에 실패했습니다."); setSending(false); setStatus(null); return; }
      poll(data.jobId);
    } catch {
      setError("네트워크 오류가 발생했습니다."); setSending(false); setStatus(null);
    }
  }

  const tab = (active: boolean) => ({
    flex: 1, padding: 8, border: "none", borderRadius: 8,
    background: active ? "#2563eb" : "#e5e7eb", color: active ? "#fff" : "#000",
  }) as const;

  return (
    <div style={{ maxWidth: 480, margin: "40px auto", padding: 24 }}>
      <h1 style={{ fontSize: 22 }}>📠 문서 보내기</h1>

      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        <button type="button" onClick={() => switchChannel("fax")} aria-pressed={channel === "fax"} style={tab(channel === "fax")}>팩스</button>
        <button type="button" onClick={() => switchChannel("email")} aria-pressed={channel === "email"} style={tab(channel === "email")}>이메일</button>
      </div>

      {channel === "fax" ? (
        <input placeholder="받는 팩스번호" value={to} onChange={(e) => setTo(e.target.value)} style={inputStyle} />
      ) : (
        <>
          <input placeholder="받는 이메일" value={to} onChange={(e) => setTo(e.target.value)} style={inputStyle} />
          <input placeholder="제목 (선택)" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} style={inputStyle} />
          <input placeholder="메시지 (선택)" value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} style={inputStyle} />
        </>
      )}

      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button type="button" onClick={() => setMode("file")} aria-pressed={mode === "file"} style={tab(mode === "file")}>파일</button>
        <button type="button" onClick={() => setMode("text")} aria-pressed={mode === "text"} style={tab(mode === "text")}>텍스트</button>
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
        {sending ? "전송 중..." : "보내기"}
      </button>

      <StatusPanel status={status} reason={reason} />
    </div>
  );
}
