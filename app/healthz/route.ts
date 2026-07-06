// 배포 헬스체크 엔드포인트. deploy.sh 가 GET /healthz 응답 "ok" 로 컨테이너 기동을 확인한다.
export const runtime = "nodejs";

export function GET() {
  return new Response("ok", {
    status: 200,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
