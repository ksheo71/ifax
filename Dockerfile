# iFax — 인터넷 팩스 웹앱. Next.js standalone 프로덕션 이미지.
# 맥미니 운영: docker compose 가 이 Dockerfile 로 빌드 → next standalone 서버 (포트 5001).
# 공용 cloudflared/caddy 가 edge_shared 안에서 ifax.myazit.kr → ifax-frontend:5001 라우팅.
# 기본 FAX_PROVIDER=mock 이라 런타임 시크릿 없이 동작한다.

# ---- 빌드 단계 ----
FROM node:22-alpine AS build
WORKDIR /app
# @napi-rs/canvas(musl native binding) 등 platform-specific optional dependency가
# alpine(musl) 환경에서 올바르게 설치되도록 컨테이너 내부에서 npm ci 실행.
RUN apk add --no-cache libc6-compat
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---- 실행 단계 ----
FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=5001
ENV HOSTNAME=0.0.0.0

# @napi-rs/canvas(musl native binding) 로드에 필요.
RUN apk add --no-cache libc6-compat

# standalone 서버 + 정적 자산
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# 텍스트→PDF 변환에 필요한 한글 폰트. 런타임에 process.cwd()/assets/fonts 에서 읽는다.
COPY --from=build /app/assets ./assets
# PWA 아이콘 등 public 정적 자산. standalone 출력엔 public 이 포함되지 않아 명시 복사.
COPY --from=build /app/public ./public
# native 모듈(@napi-rs/canvas)과 pdf-to-img/pdfjs 런타임 보장:
# standalone 트레이싱이 native .node 바이너리를 놓칠 수 있어 명시적으로 덮어쓴다.
COPY --from=build /app/node_modules/@napi-rs ./node_modules/@napi-rs
COPY --from=build /app/node_modules/pdf-to-img ./node_modules/pdf-to-img
COPY --from=build /app/node_modules/pdfjs-dist ./node_modules/pdfjs-dist

EXPOSE 5001
CMD ["node", "server.js"]
