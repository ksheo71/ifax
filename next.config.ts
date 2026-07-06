import type { NextConfig } from "next";

// output: "standalone" — 배포용 self-contained 서버(.next/standalone/server.js) 생성.
// 맥미니 Docker 이미지가 이 출력을 실행한다(README/CLAUDE.md 배포 규약).
const nextConfig: NextConfig = {
  output: "standalone",
};

export default nextConfig;
