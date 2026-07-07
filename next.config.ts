import type { NextConfig } from "next";

// output: "standalone" — 배포용 self-contained 서버(.next/standalone/server.js) 생성.
// 맥미니 Docker 이미지가 이 출력을 실행한다(README/CLAUDE.md 배포 규약).
const nextConfig: NextConfig = {
  output: "standalone",
  // pdfjs-dist(및 pdf-to-img)를 webpack 번들에 포함시키지 않고 node_modules에서 그대로
  // require 하도록 강제한다. 번들링되면 pdf.worker.mjs를 new URL(..., import.meta.url)로
  // 찾는 경로가 실제 node_modules 위치가 아닌 번들된 route 파일 위치 기준으로 깨진다.
  serverExternalPackages: ["pdfjs-dist", "pdf-to-img", "@napi-rs/canvas"],
};

export default nextConfig;
