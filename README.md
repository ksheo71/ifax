# iFax — 문서 보내기 (팩스 / 이메일)

파일(PDF/이미지) 또는 텍스트를 **팩스** 또는 **이메일**로 보낸다.
이메일은 문서 페이지를 이미지로 렌더해 본문에 인라인으로 보여주고(팩스처럼) 원본을 첨부한다.
기본은 실제 전송 없이 동작하는 mock 모드.

## 실행
```bash
npm install
npm run dev   # http://localhost:3000
```

## 테스트
```bash
npm test
```

## 환경변수
| 변수 | 기본값 | 설명 |
|---|---|---|
| FAX_PROVIDER | mock | 팩스 전송 업체 |
| EMAIL_PROVIDER | mock | 이메일 전송 (`resend`로 실발송) |
| RESEND_API_KEY | — | EMAIL_PROVIDER=resend일 때 필요 |
| EMAIL_FROM | — | 발신 주소 (예: fax@ifax.myazit.kr) |

## 실제 이메일 발송 (Resend)
1. Resend 계정 생성 후 API 키 발급
2. 발신 도메인(예: `ifax.myazit.kr`) 인증 — Resend 대시보드가 안내하는 SPF/DKIM 레코드를 Cloudflare DNS에 추가
3. 운영 `.env`에 `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM` 설정 후 재배포

## 실제 팩스 발송
`lib/fax/`에 업체 provider 추가 + `FAX_PROVIDER` 설정.
