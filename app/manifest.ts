import type { MetadataRoute } from "next";

// PWA 매니페스트. /manifest.webmanifest 로 서빙된다.
// 아이콘(192/512)은 public/ 에 있고 standalone 이미지가 이를 복사해 서빙한다(Dockerfile).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "iFax — 문서 보내기",
    short_name: "iFax",
    description: "문서를 팩스 또는 이메일로 전송",
    start_url: "/",
    display: "standalone",
    background_color: "#f5f6f8",
    theme_color: "#111827",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
