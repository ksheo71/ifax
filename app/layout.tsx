import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "인터넷 팩스 보내기",
  description: "파일 또는 텍스트를 팩스로 전송",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
