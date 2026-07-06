"use client";
import { useRef, useState } from "react";

export function FileDropzone({
  file,
  onFile,
}: {
  file: File | null;
  onFile: (f: File | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const f = e.dataTransfer.files?.[0] ?? null;
        onFile(f);
      }}
      style={{
        border: `2px dashed ${dragging ? "#2563eb" : "#c9ced6"}`,
        borderRadius: 8,
        padding: 24,
        textAlign: "center",
        cursor: "pointer",
        background: "#fff",
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        hidden
        onChange={(e) => onFile(e.target.files?.[0] ?? null)}
      />
      {file ? <span>📄 {file.name}</span> : <span>📎 PDF/이미지를 드래그하거나 클릭해 선택</span>}
    </div>
  );
}
