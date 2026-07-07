# 이메일 전송 채널 — 설계 문서

**작성일:** 2026-07-07
**상태:** 확정 (구현 대기)
**기반:** 기존 인터넷 팩스 웹앱([2026-07-06-internet-fax-design.md](2026-07-06-internet-fax-design.md))에 이메일 전송 채널 추가

## 1. 개요

문서(PDF/이미지/텍스트)를 **팩스처럼 이메일 본문에 인라인으로 보이게** 전송하는 채널을 추가한다. 받는 사람은 메일을 열면 본문에서 스크롤하며 문서 페이지를 스캔본처럼 바로 본다(별도 첨부 열람 불필요). 원본 파일도 함께 첨부한다.

### 핵심 결정
- 매 전송마다 **채널을 하나 선택**(팩스 | 이메일). 동시 전송 아님.
- 이메일은 **실제 발송**(Resend). 단 어댑터로 추상화하여 `mock`(기본/CI) + `resend`(운영) 전환.
- **PDF 업로드 지원**(페이지를 이미지로 래스터화 필요).
- 팩스/이메일 두 채널이 **같은 job 저장소 + 상태 폴링 UI**를 공유.

### 비목표 (v2)
- 보내기 전 페이지 이미지 미리보기
- 동시 다채널 전송, 다중 수신자
- 전송 이력 영구 저장, 로그인/결제

## 2. 채널 모델 & 아키텍처

```
[브라우저]  채널 토글(팩스/이메일) + 수신자 + 문서
     │  POST /api/send  { channel, to, mode, file|text, subject?, message? }
     ▼
[핸들러]  channel 로 분기
     ├─ fax   → (텍스트면 PDF변환) → FaxProvider.send()      (기존 그대로)
     └─ email → toPageImages(문서) → EmailProvider.send()
                       ├─ toPageImages(): PDF→페이지 PNG / 업로드이미지→그대로 / 텍스트→PDF→PNG
                       ├─ 원본 파일 = 첨부 (PDF/이미지)
                       └─ HTML 본문에 <img src="cid:page-N"> 인라인 + 원본 첨부
     ▼
[job 저장소]  {channel, status, reason?}  ← 두 채널 공용, 상태의 단일 소스
     ▲
[브라우저]  GET /api/status/:id 폴링 (기존 StatusPanel 재사용)
```

### 설계 결정
- **EmailProvider 어댑터**: `mock`(기본, 키 없이 동작) + `resend`(실발송). 환경변수 `EMAIL_PROVIDER`로 전환. 팩스와 동일 패턴.
- **엔드포인트 일반화**: `POST /api/fax` → `POST /api/send`(channel 분기), `GET /api/fax/[id]` → `GET /api/status/[id]`. 기존 fax 전용 라우트는 제거하고 프론트도 갱신.
- **새 의존성**: PDF→이미지 래스터화에 `pdfjs-dist` + `@napi-rs/canvas`. Docker(arm64/alpine) 빌드에서 네이티브 모듈 동작을 **구현 초반에 검증**(리스크 지점).
- **상태 일원화**: 저장소를 상태의 단일 소스로. 이메일은 발송 즉시 success/failed 확정해 저장. 팩스도 기존 이중 저장소(최종 리뷰 지적) 대신 저장소 기준으로 정리.

## 3. 화면 & 사용자 흐름

단일 페이지 유지. 최상단에 채널 토글 추가.

```
┌───────────────────────────────────────────┐
│   📠 문서 보내기                            │
│   ( ● 팩스   ○ 이메일 )                     │
├───────────────────────────────────────────┤
│  [팩스 모드]  받는 팩스번호 [02-1234-5678]  │
│  [이메일 모드]                              │
│    받는 이메일  [someone@example.com]       │
│    제목(선택)   [문서가 도착했습니다]        │
│    메시지(선택) [한 줄 메모…]               │
├───────────────────────────────────────────┤
│  보낼 내용 ( ● 파일  ○ 텍스트 )  [드롭존/입력] │
│              [  보내기  ]                   │
├───────────────────────────────────────────┤
│  전송 상태  ⏳ 전송중 → ✅ 성공 / ❌ 실패     │
└───────────────────────────────────────────┘
```

### 흐름
1. 채널 선택 → 수신자 입력란이 팩스번호/이메일로 전환
2. 이메일이면 제목·메시지(둘 다 선택) 노출
3. 문서(파일/텍스트) 선택 — 기존과 동일
4. "보내기" → 상태 폴링 → 성공/실패

### 검증/에러 (한국어)
- 팩스: 기존 번호 검증 유지
- 이메일: 형식 검증(`x@y.z`), 제목 ≤ 200자, 메시지 ≤ 2,000자
- 문서: 형식·용량(10MB) 공통 검증
- 이메일 실패 사유 표시(예: "이메일 발송에 실패했습니다 — 주소를 확인해주세요")

## 4. 데이터 흐름 & 래스터화

```
POST /api/send { channel:"email", to, mode, file|text, subject?, message? }
  1. 이메일 형식 검증 → 실패 400
  2. 문서 준비:
     - mode=text → textToPdf(text) → pdfBytes (원본 첨부)
     - mode=file(PDF) → 업로드 PDF → pdfBytes
     - mode=file(이미지) → 업로드 이미지 = pageImages 1장 + 원본 첨부
  3. toPageImages():
     - PDF → pdfjs-dist 렌더 → @napi-rs/canvas → PNG[] (최대 20페이지)
     - 이미지 업로드 → 그 이미지 1장 그대로
  4. EmailProvider.send({ to, subject, message, pageImages, attachment })
     - HTML 본문: (메시지) + <img src="cid:page-1"> … <img src="cid:page-N">
     - inline 이미지: CID 첨부 (multipart/related)
     - 원본 파일: 일반 첨부
  5. 결과(success/failed)를 job 저장소에 기록 → { jobId }
GET /api/status/:id → 저장된 상태 반환
```

### 핵심 유닛(작게 분리)
- `lib/render/page-images.ts` — `toPageImages(input): Promise<Buffer[]>`. 유일한 네이티브 의존성 격리 지점.
- `lib/email/compose.ts` — pageImages + 메시지 → HTML 본문 + CID 첨부 목록(순수 함수).
- `lib/email/{types,mock-provider,resend-provider,index}.ts` — 팩스와 동일 패턴.
- `lib/validation.ts` — `validateEmail()`, 제목/메시지 길이 상한 추가.

### 상한/안전장치
- PDF 페이지 **최대 20장**(초과 시 400 + 안내)
- 인라인 렌더 해상도 ~150 DPI 상당(메일 용량 억제)
- 이메일 총 첨부 상한 20MB 체크
- 제목 200자 / 메시지 2,000자 상한

## 5. EmailProvider 인터페이스 & 상태 모델

```typescript
interface EmailSendInput {
  to: string;
  subject: string;            // 비면 기본값 "문서가 도착했습니다"
  message?: string;
  pageImages: Buffer[];       // 인라인 PNG
  attachment: { filename: string; content: Buffer; contentType: string };
}
interface EmailProvider {
  send(input: EmailSendInput): Promise<{ status: 'success' | 'failed'; reason?: string }>;
}
```
- `MockProvider`(기본): 실제 발송 없이 성공 반환(키 없이 CI 동작)
- `ResendProvider`: `RESEND_API_KEY`로 Resend API 호출, `EMAIL_FROM`(예: `fax@ifax.myazit.kr`) 발송
- `EMAIL_PROVIDER` 환경변수로 선택(기본 `mock`, 운영 `resend`)

**상태 모델:** 이메일은 Resend 응답 즉시 success/failed 확정 → 저장소 기록. 폴링 UI 첫 폴에서 결과 표시. 저장소를 단일 소스로 삼아 팩스 상태도 일원화.

## 6. 테스트 (TDD)

- `validateEmail` 단위 테스트
- `toPageImages`: 작은 PDF → PNG 배열, 페이지 수 상한, 이미지 입력 통과
- `compose`: pageImages·메시지 → HTML(`cid:` 참조 수 = 페이지 수) + CID 첨부 목록
- `MockEmailProvider`: 성공/실패 반환
- `handleSend`: channel=email 정상(201), 잘못된 이메일(400), channel=fax 회귀 없음
- 프론트: 채널 토글 시 입력란 전환, 이메일 제출→폴링→성공

## 7. 배포 시 추가 세팅 (구현 후 안내)

- Resend 계정 + API 키
- `myazit.kr` 도메인 인증(Cloudflare DNS에 SPF/DKIM 레코드)
- 운영 `.env`에 `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM`
- Docker 이미지에 `@napi-rs/canvas`(arm64/musl) 빌드·런타임 검증

## 8. 기술 스택 (추가분)

- Resend(이메일 발송)
- pdfjs-dist + @napi-rs/canvas(PDF→PNG 래스터화)
- 기존: Next.js 15, TypeScript, pdf-lib, Vitest
