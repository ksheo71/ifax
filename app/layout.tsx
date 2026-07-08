import type { Metadata, Viewport } from "next";
import "./globals.css";

// app/icon.png, app/apple-icon.png 는 Next 파일 규약으로 자동 <link> 처리된다.
export const metadata: Metadata = {
  title: "iFax — 문서 보내기 (팩스/이메일)",
  description: "문서를 팩스 또는 이메일로 전송",
  manifest: "/manifest.webmanifest",
};

export const viewport: Viewport = {
  themeColor: "#111827",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
