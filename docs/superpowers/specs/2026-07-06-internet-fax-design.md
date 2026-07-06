# 인터넷 팩스 웹앱 — 설계 문서

**작성일:** 2026-07-06
**상태:** 확정 (구현 대기)

## 1. 개요

로그인 없이, 파일(PDF/이미지) 또는 텍스트를 입력해 **국내 팩스 1건**을 보내고 전송 상태를 확인하는 Next.js 풀스택 웹앱. 실제 팩스 업체는 어댑터로 추상화하여, 지금은 Mock으로 완전히 동작하고 나중에 API 키만 넣으면 실전 전환된다.

### 목표
- 실제 국내 팩스 전송을 지향 (한국 팩스 번호 중심)
- API 키 없이도 처음부터 끝까지 동작하는 데모 가능 (Mock provider)
- 업체 종속 없이 어댑터 교체만으로 실전 전환

### 비목표 (v2로 연기)
- 표지(Cover Page) 자동 생성
- 다중 수신자 동시 전송
- 영구 전송 이력 저장
- 로그인 / 회원 / 결제·크레딧

## 2. 아키텍처

```
[브라우저]
   │  ① 팩스번호 + (파일 업로드 or 텍스트) 입력
   ▼
[Next.js API Route: POST /api/fax]
   │  ② 입력 검증 → 텍스트면 PDF 변환 → FaxProvider.send() 호출
   ▼
[FaxProvider 어댑터]  ←── 인터페이스 하나, 구현 여러 개
   ├─ MockProvider    (기본: 가짜 jobId 반환, 3~5초 뒤 성공/실패)
   └─ (미래) AligoProvider / NcpProvider 등 실 업체
   │
   ▼
[전송 job 상태 저장]  (인메모리 Map)
   ▲
   │  ③ 브라우저가 GET /api/fax/:id 로 상태 폴링 (전송중→성공/실패)
[브라우저]
```

### 핵심 설계 원칙
- `FaxProvider`는 인터페이스 하나(`send()`, `getStatus()`)로 정의 → Mock/실업체를 갈아끼워도 나머지 코드는 불변
- 환경변수 `FAX_PROVIDER=mock`(기본) / `aligo` 등으로 전환
- 실제 API 키가 없어도 전 구간 동작

## 3. 화면 & 사용자 흐름

단일 페이지(`/`)로 처리. 화면 전환 없음.

```
┌─────────────────────────────────────┐
│   📠  인터넷 팩스 보내기               │
├─────────────────────────────────────┤
│  받는 팩스번호  [ 02-1234-5678    ]   │
│  보낼 내용  ( • 파일   ○ 텍스트 )     │  ← 탭/토글
│  ┌─────────────────────────────┐     │
│  │  📎 PDF/이미지 드래그 또는 클릭 │     │  ← 파일 모드
│  └─────────────────────────────┘     │
│  (텍스트 모드면 큰 입력창)             │
│           [  팩스 보내기  ]           │
├─────────────────────────────────────┤
│  전송 상태                            │
│  ⏳ 전송중...  →  ✅ 성공 / ❌ 실패    │
└─────────────────────────────────────┘
```

### 흐름
1. 팩스번호 입력 (형식 검증: 숫자/하이픈)
2. 파일 또는 텍스트 중 하나 선택
   - 파일: PDF·JPG·PNG 허용, 용량 제한 10MB
   - 텍스트: 입력 글을 서버에서 PDF로 변환
3. "팩스 보내기" 클릭 → 버튼 비활성화, 상태 영역에 "전송중"
4. 서버가 jobId 반환 → 브라우저가 1.5초 간격 상태 폴링
5. "전송 성공 ✅" 또는 "실패 ❌ (사유)" 표시, 버튼 재활성화

### 에러 처리
번호 형식 오류 / 파일 없음·형식·용량 초과 / 전송 실패 각각에 대해 명확한 한국어 메시지 노출.

## 4. 파일 구조

```
iFax/
├─ app/
│  ├─ page.tsx                # 메인 화면 (팩스 전송 폼)
│  ├─ layout.tsx              # 기본 레이아웃
│  └─ api/
│     └─ fax/
│        ├─ route.ts          # POST /api/fax   (전송 시작)
│        └─ [id]/route.ts     # GET /api/fax/:id (상태 조회)
├─ lib/
│  ├─ fax/
│  │  ├─ provider.ts          # FaxProvider 인터페이스 정의
│  │  ├─ mock-provider.ts     # Mock 구현 (기본)
│  │  ├─ index.ts             # 환경변수 보고 provider 선택
│  │  └─ types.ts             # FaxJob, FaxStatus 등 타입
│  ├─ text-to-pdf.ts          # 텍스트 → PDF 변환
│  ├─ store.ts                # job 상태 저장 (인메모리 Map)
│  └─ validation.ts           # 팩스번호/파일 검증
├─ components/
│  ├─ FaxForm.tsx             # 입력 폼 (번호 + 파일/텍스트 토글)
│  ├─ FileDropzone.tsx        # 드래그앤드롭 파일 업로드
│  └─ StatusPanel.tsx         # 전송 상태 표시 + 폴링
└─ (package.json, tsconfig.json, next.config 등)
```

### 핵심 인터페이스 (설계의 심장)

```typescript
// lib/fax/provider.ts
interface FaxProvider {
  send(input: {
    to: string;              // 수신 팩스번호
    file: Buffer;            // 보낼 문서(PDF)
    filename: string;
  }): Promise<{ jobId: string }>;

  getStatus(jobId: string): Promise<{
    status: 'pending' | 'sending' | 'success' | 'failed';
    reason?: string;         // 실패 시 사유
  }>;
}
```

Mock이든 실제 업체든 이 인터페이스만 지키면 나머지 코드는 불변. 실 업체 연결 시 `aligo-provider.ts` 하나 추가 + 환경변수 변경으로 완료.

### 저장소 주의점
인메모리 `store.ts`는 서버 재시작 시 job 이력이 소실됨. MVP엔 충분. 필요 시 나중에 파일/DB로 교체 가능하도록 작은 인터페이스로 감싼다.

## 5. 데이터 흐름 상세

```
1. 브라우저 → POST /api/fax (multipart/form-data: to + file 또는 to + text)
2. 서버:
   - to 번호 검증 (실패 시 400 + 메시지)
   - text 모드 → text-to-pdf 로 PDF Buffer 생성
   - file 모드 → 업로드 파일 검증(형식/용량) 후 Buffer
   - provider.send({to, file, filename}) → jobId
   - store 에 {jobId, status:'sending', createdAt} 저장
   - 브라우저에 { jobId } 반환
3. 브라우저 → GET /api/fax/:jobId 를 1.5초 간격 폴링 (success/failed 까지)
4. Mock: send 후 3~5초 뒤 success(90%)/failed(10%) 자동 처리
```

### 텍스트→PDF
`pdf-lib` 등 순수 JS 라이브러리 사용 (외부 바이너리 불필요, Vercel 배포 안전). 한글 폰트 임베딩 포함하여 한글 깨짐 방지.

## 6. 테스트 (TDD)

- `validation.ts` — 팩스번호/파일 검증 단위 테스트
- `mock-provider.ts` — send/getStatus 동작 및 상태 전이 테스트
- `text-to-pdf.ts` — 텍스트 입력 시 유효한 PDF Buffer 생성 확인
- API route — 정상 전송 / 잘못된 번호 / 파일 없음 각 케이스
- 프론트 — 폼 검증, 폴링 상태 전이 핵심 로직

## 7. 기술 스택

- Next.js (App Router) + TypeScript
- pdf-lib (텍스트→PDF)
- 테스트: Vitest (또는 Jest)
- 배포 대상(선택): Vercel
