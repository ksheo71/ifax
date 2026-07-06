# iFax — 인터넷 팩스 웹앱. Next.js standalone 프로덕션 이미지.
# 맥미니 운영: docker compose 가 이 Dockerfile 로 빌드 → next standalone 서버 (포트 5001).
# 공용 cloudflared/caddy 가 edge_shared 안에서 ifax.myazit.kr → ifax-frontend:5001 라우팅.
# 기본 FAX_PROVIDER=mock 이라 런타임 시크릿 없이 동작한다.

# ---- 빌드 단계 ----
FROM node:22-alpine AS build
WORKDIR /app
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

# standalone 서버 + 정적 자산. self-contained (node_modules 최소 포함).
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
# 텍스트→PDF 변환에 필요한 한글 폰트. 런타임에 process.cwd()/assets/fonts 에서 읽는다.
COPY --from=build /app/assets ./assets

EXPOSE 5001
CMD ["node", "server.js"]
