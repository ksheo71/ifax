#!/usr/bin/env bash
# iFax(인터넷 팩스) 운영 배포 스크립트 (sql-formatter/cashbook deploy.sh 패턴).
#
# 위치: /opt/stack/services/public/myazit.kr/ifax/repo/scripts/deploy.sh
#   (GitHub clone 의 일부 — 자기 자신도 git reset 으로 갱신된다)
#
# 호출 경로:
#   - GitHub Actions(.github/workflows/deploy.yml)가 main push 시 self-hosted runner 에서 실행
#   - 운영자가 맥미니에서 직접 실행해도 동일하게 동작
#
# 동작:
#   1. origin/main 강제 동기화
#   2. docker compose up -d --build (Next.js standalone -> ifax-frontend:5001)
#   3. /healthz 헬스체크 (최대 60초)
set -euo pipefail

DEPLOY_ROOT="/opt/stack/services/public/myazit.kr/ifax"
REPO_DIR="$DEPLOY_ROOT/repo"
ENV_FILE="$DEPLOY_ROOT/.env"
COMPOSE_FILE="$REPO_DIR/docker-compose.yml"
CONTAINER="ifax-frontend"
PORT=5001

log()  { printf '\033[1;34m[deploy]\033[0m %s\n' "$*"; }
fail() { printf '\033[1;31m[deploy:FAIL]\033[0m %s\n' "$*" >&2; exit 1; }

command -v docker >/dev/null            || fail "docker 미설치"
docker compose version >/dev/null 2>&1  || fail "docker compose 플러그인 필요"
[ -d "$REPO_DIR/.git" ]                 || fail "repo 없음: $REPO_DIR (git clone 필요)"
[ -f "$COMPOSE_FILE" ]                  || fail "compose 없음: $COMPOSE_FILE"

cd "$REPO_DIR"

log "origin/main 동기화"
git fetch --prune origin
BEFORE_SHA=$(git rev-parse --short HEAD || echo none)
git reset --hard origin/main
AFTER_SHA=$(git rev-parse --short HEAD)
log "HEAD: $BEFORE_SHA -> $AFTER_SHA"

# .env 는 선택(기본 mock 동작). 있으면 --env-file 로 주입.
ENV_ARGS=()
[ -f "$ENV_FILE" ] && ENV_ARGS=(--env-file "$ENV_FILE")

log "docker compose up -d --build --force-recreate"
docker compose "${ENV_ARGS[@]}" -f "$COMPOSE_FILE" up -d --build --force-recreate --remove-orphans

log "dangling 이미지 정리"
docker image prune -f >/dev/null

log "$CONTAINER /healthz 헬스체크 (최대 60초)"
for i in $(seq 1 30); do
  if docker exec "$CONTAINER" wget -qO- --timeout=2 "http://127.0.0.1:$PORT/healthz" 2>/dev/null | grep -qx "ok"; then
    log "정상 (attempt $i) — deploy OK ($AFTER_SHA)"
    exit 0
  fi
  sleep 2
done

fail "/healthz 60초 내 응답 없음 — docker logs $CONTAINER 확인"
