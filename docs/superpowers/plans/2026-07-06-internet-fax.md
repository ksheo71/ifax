# 인터넷 팩스 웹앱 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 로그인 없이 파일(PDF/이미지) 또는 텍스트를 국내 팩스 1건으로 전송하고 상태를 확인하는 Next.js 웹앱을, 실제 업체 대신 Mock 어댑터로 완전 동작하도록 만든다.

**Architecture:** Next.js(App Router) + TypeScript 풀스택. `FaxProvider` 인터페이스로 전송 업체를 추상화하고 기본 구현으로 `MockProvider`를 둔다. API Route가 입력 검증 → (텍스트면) PDF 변환 → `provider.send()` → 인메모리 store에 job 저장, 브라우저는 job 상태를 폴링한다.

**Tech Stack:** Next.js 15 (App Router), TypeScript, pdf-lib(+@pdf-lib/fontkit, 한글 폰트 임베딩), Vitest, React 19.

## Global Constraints

- 런타임: Node.js 22, npm 10 (설치된 버전 기준).
- 모든 API Route는 `export const runtime = 'nodejs'` (Buffer/파일 처리 위해 edge 금지).
- 파일 업로드 허용 형식: `application/pdf`, `image/jpeg`, `image/png`. 용량 상한: 10MB.
- 사용자 노출 메시지는 전부 한국어.
- 환경변수 `FAX_PROVIDER` 미설정 시 기본값 `mock`.
- Provider 상태 값은 정확히 `'pending' | 'sending' | 'success' | 'failed'` 네 가지.
- 텍스트→PDF는 한글 폰트를 임베딩하여 깨짐이 없어야 한다(외부 바이너리 사용 금지, 순수 JS).

---

## Task 0: 프로젝트 스캐폴딩 & 도구 설정

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `.gitignore`(존재 시 수정), `app/layout.tsx`, `app/page.tsx`(임시), `app/globals.css`

**Interfaces:**
- Consumes: 없음
- Produces: 빌드/테스트 가능한 Next.js 프로젝트. `npm test`(Vitest), `npm run dev`(Next) 동작.

- [ ] **Step 1: package.json 생성**

`package.json`:
```json
{
  "name": "ifax",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "next": "^15.1.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "pdf-lib": "^1.17.1",
    "@pdf-lib/fontkit": "^1.1.1"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "typescript": "^5.7.0",
    "vitest": "^2.1.0",
    "@vitejs/plugin-react": "^4.3.0",
    "jsdom": "^25.0.0",
    "@testing-library/react": "^16.1.0",
    "@testing-library/jest-dom": "^6.6.0"
  }
}
```

- [ ] **Step 2: tsconfig.json 생성**

`tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "ES2022"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./*"] }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

- [ ] **Step 3: next.config.ts 와 vitest.config.ts 생성**

`next.config.ts`:
```typescript
import type { NextConfig } from "next";
const nextConfig: NextConfig = {};
export default nextConfig;
```

`vitest.config.ts`:
```typescript
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
  },
  resolve: {
    alias: { "@": new URL("./", import.meta.url).pathname },
  },
});
```

`vitest.setup.ts`:
```typescript
import "@testing-library/jest-dom/vitest";
```

- [ ] **Step 4: 최소 레이아웃/페이지/스타일 생성**

`app/layout.tsx`:
```tsx
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "인터넷 팩스 보내기",
  description: "파일 또는 텍스트를 팩스로 전송",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
```

`app/globals.css`:
```css
* { box-sizing: border-box; }
body { margin: 0; font-family: -apple-system, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; background: #f5f6f8; color: #1a1a1a; }
```

`app/page.tsx` (임시, Task 8에서 교체):
```tsx
export default function Home() {
  return <main>iFax</main>;
}
```

- [ ] **Step 5: 의존성 설치 & 빌드 확인**

Run: `npm install`
Expected: 에러 없이 설치 완료.

Run: `npm run build`
Expected: Next 빌드 성공 ("Compiled successfully").

- [ ] **Step 6: Vitest 동작용 스모크 테스트**

`lib/smoke.test.ts`:
```typescript
import { describe, it, expect } from "vitest";
describe("smoke", () => {
  it("runs", () => { expect(1 + 1).toBe(2); });
});
```

Run: `npm test`
Expected: PASS (1 passed).

- [ ] **Step 7: 커밋**

```bash
git add -A
git commit -m "chore: scaffold Next.js + Vitest project"
```

---

## Task 1: 도메인 타입 정의

**Files:**
- Create: `lib/fax/types.ts`

**Interfaces:**
- Consumes: 없음
- Produces:
  - `type FaxStatus = 'pending' | 'sending' | 'success' | 'failed'`
  - `interface FaxSendInput { to: string; file: Buffer; filename: string }`
  - `interface FaxSendResult { jobId: string }`
  - `interface FaxStatusResult { status: FaxStatus; reason?: string }`
  - `interface FaxProvider { send(input: FaxSendInput): Promise<FaxSendResult>; getStatus(jobId: string): Promise<FaxStatusResult> }`
  - `interface FaxJob { jobId: string; to: string; status: FaxStatus; reason?: string; createdAt: number }`

- [ ] **Step 1: 타입 파일 작성 (테스트 불필요 — 순수 타입)**

`lib/fax/types.ts`:
```typescript
export type FaxStatus = "pending" | "sending" | "success" | "failed";

export interface FaxSendInput {
  to: string;
  file: Buffer;
  filename: string;
}

export interface FaxSendResult {
  jobId: string;
}

export interface FaxStatusResult {
  status: FaxStatus;
  reason?: string;
}

export interface FaxProvider {
  send(input: FaxSendInput): Promise<FaxSendResult>;
  getStatus(jobId: string): Promise<FaxStatusResult>;
}

export interface FaxJob {
  jobId: string;
  to: string;
  status: FaxStatus;
  reason?: string;
  createdAt: number;
}
```

- [ ] **Step 2: 타입체크 통과 확인**

Run: `npx tsc --noEmit`
Expected: 에러 없음.

- [ ] **Step 3: 커밋**

```bash
git add lib/fax/types.ts
git commit -m "feat: define fax domain types"
```

---

## Task 2: 입력 검증 (validation)

**Files:**
- Create: `lib/validation.ts`, `lib/validation.test.ts`

**Interfaces:**
- Consumes: 없음
- Produces:
  - `const MAX_FILE_BYTES = 10 * 1024 * 1024`
  - `const ALLOWED_MIME = ['application/pdf', 'image/jpeg', 'image/png']`
  - `function normalizeFaxNumber(raw: string): string` — 숫자만 남긴 문자열 반환
  - `function validateFaxNumber(raw: string): { ok: true; value: string } | { ok: false; error: string }`
  - `function validateFile(file: { type: string; size: number }): { ok: true } | { ok: false; error: string }`

- [ ] **Step 1: 실패하는 테스트 작성**

`lib/validation.test.ts`:
```typescript
import { describe, it, expect } from "vitest";
import { normalizeFaxNumber, validateFaxNumber, validateFile } from "./validation";

describe("normalizeFaxNumber", () => {
  it("strips hyphens and spaces", () => {
    expect(normalizeFaxNumber("02-1234-5678")).toBe("0212345678");
    expect(normalizeFaxNumber(" 031 123 4567 ")).toBe("0311234567");
  });
});

describe("validateFaxNumber", () => {
  it("accepts a valid domestic number", () => {
    expect(validateFaxNumber("02-1234-5678")).toEqual({ ok: true, value: "0212345678" });
  });
  it("rejects empty", () => {
    const r = validateFaxNumber("");
    expect(r.ok).toBe(false);
  });
  it("rejects too short", () => {
    expect(validateFaxNumber("123").ok).toBe(false);
  });
  it("rejects non-digit garbage", () => {
    expect(validateFaxNumber("abc-defg").ok).toBe(false);
  });
});

describe("validateFile", () => {
  it("accepts pdf under limit", () => {
    expect(validateFile({ type: "application/pdf", size: 1000 })).toEqual({ ok: true });
  });
  it("rejects disallowed type", () => {
    expect(validateFile({ type: "text/plain", size: 1000 }).ok).toBe(false);
  });
  it("rejects oversize", () => {
    expect(validateFile({ type: "application/pdf", size: 11 * 1024 * 1024 }).ok).toBe(false);
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npm test -- lib/validation.test.ts`
Expected: FAIL (모듈/함수 없음).

- [ ] **Step 3: 최소 구현**

`lib/validation.ts`:
```typescript
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ALLOWED_MIME = ["application/pdf", "image/jpeg", "image/png"] as const;

export function normalizeFaxNumber(raw: string): string {
  return raw.replace(/\D/g, "");
}

export function validateFaxNumber(
  raw: string
): { ok: true; value: string } | { ok: false; error: string } {
  const value = normalizeFaxNumber(raw);
  if (value.length === 0) return { ok: false, error: "팩스번호를 입력해주세요." };
  if (value.length < 8 || value.length > 12) {
    return { ok: false, error: "올바른 팩스번호 형식이 아닙니다." };
  }
  return { ok: true, value };
}

export function validateFile(
  file: { type: string; size: number }
): { ok: true } | { ok: false; error: string } {
  if (!(ALLOWED_MIME as readonly string[]).includes(file.type)) {
    return { ok: false, error: "PDF, JPG, PNG 파일만 보낼 수 있습니다." };
  }
  if (file.size > MAX_FILE_BYTES) {
    return { ok: false, error: "파일 용량은 최대 10MB까지 가능합니다." };
  }
  return { ok: true };
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npm test -- lib/validation.test.ts`
Expected: PASS (all).

- [ ] **Step 5: 커밋**

```bash
git add lib/validation.ts lib/validation.test.ts
git commit -m "feat: add fax number and file validation"
```

---

## Task 3: 인메모리 job 저장소 (store)

**Files:**
- Create: `lib/store.ts`, `lib/store.test.ts`

**Interfaces:**
- Consumes: `FaxJob`, `FaxStatus`, `FaxStatusResult` from `lib/fax/types.ts`
- Produces:
  - `function createJob(job: FaxJob): void`
  - `function getJob(jobId: string): FaxJob | undefined`
  - `function updateJob(jobId: string, patch: Partial<Pick<FaxJob, 'status' | 'reason'>>): void`
  - 모듈 스코프 `Map<string, FaxJob>` (싱글턴). globalThis에 캐시하여 dev 핫리로드 시 유지.

- [ ] **Step 1: 실패하는 테스트 작성**

`lib/store.test.ts`:
```typescript
import { describe, it, expect } from "vitest";
import { createJob, getJob, updateJob } from "./store";

describe("store", () => {
  it("creates and retrieves a job", () => {
    createJob({ jobId: "j1", to: "0212345678", status: "sending", createdAt: 1 });
    expect(getJob("j1")?.status).toBe("sending");
  });
  it("returns undefined for unknown job", () => {
    expect(getJob("nope")).toBeUndefined();
  });
  it("updates status and reason", () => {
    createJob({ jobId: "j2", to: "0212345678", status: "sending", createdAt: 1 });
    updateJob("j2", { status: "failed", reason: "회선 오류" });
    expect(getJob("j2")).toMatchObject({ status: "failed", reason: "회선 오류" });
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npm test -- lib/store.test.ts`
Expected: FAIL.

- [ ] **Step 3: 최소 구현**

`lib/store.ts`:
```typescript
import type { FaxJob } from "./fax/types";

const globalForStore = globalThis as unknown as { __faxJobs?: Map<string, FaxJob> };
const jobs: Map<string, FaxJob> = globalForStore.__faxJobs ?? new Map();
globalForStore.__faxJobs = jobs;

export function createJob(job: FaxJob): void {
  jobs.set(job.jobId, job);
}

export function getJob(jobId: string): FaxJob | undefined {
  return jobs.get(jobId);
}

export function updateJob(
  jobId: string,
  patch: Partial<Pick<FaxJob, "status" | "reason">>
): void {
  const existing = jobs.get(jobId);
  if (!existing) return;
  jobs.set(jobId, { ...existing, ...patch });
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npm test -- lib/store.test.ts`
Expected: PASS.

- [ ] **Step 5: 커밋**

```bash
git add lib/store.ts lib/store.test.ts
git commit -m "feat: add in-memory fax job store"
```

---

## Task 4: Mock 팩스 provider

**Files:**
- Create: `lib/fax/mock-provider.ts`, `lib/fax/mock-provider.test.ts`

**Interfaces:**
- Consumes: `FaxProvider`, `FaxSendInput`, `FaxSendResult`, `FaxStatusResult` from `lib/fax/types.ts`
- Produces:
  - `class MockProvider implements FaxProvider`
  - 생성자 옵션 `{ delayMs?: number; failRate?: number; idSeq?: () => string }` (테스트 결정성 위해 주입 가능)
  - `send()`는 즉시 `sending` job을 내부에 만들고 `delayMs` 뒤 `success`/`failed`로 전이
  - `getStatus()`는 현재 상태 반환

- [ ] **Step 1: 실패하는 테스트 작성**

`lib/fax/mock-provider.test.ts`:
```typescript
import { describe, it, expect } from "vitest";
import { MockProvider } from "./mock-provider";

const pdf = Buffer.from("%PDF-1.4 fake");

describe("MockProvider", () => {
  it("send returns a jobId and starts as sending", async () => {
    const p = new MockProvider({ delayMs: 10000, failRate: 0 });
    const { jobId } = await p.send({ to: "0212345678", file: pdf, filename: "a.pdf" });
    expect(jobId).toBeTruthy();
    expect((await p.getStatus(jobId)).status).toBe("sending");
  });

  it("transitions to success after delay when failRate=0", async () => {
    const p = new MockProvider({ delayMs: 5, failRate: 0 });
    const { jobId } = await p.send({ to: "0212345678", file: pdf, filename: "a.pdf" });
    await new Promise((r) => setTimeout(r, 20));
    expect((await p.getStatus(jobId)).status).toBe("success");
  });

  it("transitions to failed with reason when failRate=1", async () => {
    const p = new MockProvider({ delayMs: 5, failRate: 1 });
    const { jobId } = await p.send({ to: "0212345678", file: pdf, filename: "a.pdf" });
    await new Promise((r) => setTimeout(r, 20));
    const s = await p.getStatus(jobId);
    expect(s.status).toBe("failed");
    expect(s.reason).toBeTruthy();
  });

  it("unknown jobId returns failed", async () => {
    const p = new MockProvider();
    expect((await p.getStatus("nope")).status).toBe("failed");
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npm test -- lib/fax/mock-provider.test.ts`
Expected: FAIL.

- [ ] **Step 3: 최소 구현**

`lib/fax/mock-provider.ts`:
```typescript
import type {
  FaxProvider,
  FaxSendInput,
  FaxSendResult,
  FaxStatus,
  FaxStatusResult,
} from "./types";

interface MockOptions {
  delayMs?: number;
  failRate?: number;
  idSeq?: () => string;
}

export class MockProvider implements FaxProvider {
  private statuses = new Map<string, FaxStatusResult>();
  private counter = 0;
  private delayMs: number;
  private failRate: number;
  private idSeq?: () => string;

  constructor(opts: MockOptions = {}) {
    this.delayMs = opts.delayMs ?? 4000;
    this.failRate = opts.failRate ?? 0.1;
    this.idSeq = opts.idSeq;
  }

  private nextId(): string {
    if (this.idSeq) return this.idSeq();
    this.counter += 1;
    return `mock-${Date.now()}-${this.counter}`;
  }

  async send(_input: FaxSendInput): Promise<FaxSendResult> {
    const jobId = this.nextId();
    this.statuses.set(jobId, { status: "sending" });
    setTimeout(() => {
      const failed = Math.random() < this.failRate;
      const next: FaxStatus = failed ? "failed" : "success";
      this.statuses.set(jobId, {
        status: next,
        reason: failed ? "상대 팩스가 응답하지 않습니다." : undefined,
      });
    }, this.delayMs);
    return { jobId };
  }

  async getStatus(jobId: string): Promise<FaxStatusResult> {
    return this.statuses.get(jobId) ?? { status: "failed", reason: "알 수 없는 전송입니다." };
  }
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npm test -- lib/fax/mock-provider.test.ts`
Expected: PASS.

- [ ] **Step 5: 커밋**

```bash
git add lib/fax/mock-provider.ts lib/fax/mock-provider.test.ts
git commit -m "feat: add mock fax provider"
```

---

## Task 5: Provider 선택기 (환경변수 기반)

**Files:**
- Create: `lib/fax/index.ts`, `lib/fax/index.test.ts`

**Interfaces:**
- Consumes: `FaxProvider` from `./types`, `MockProvider` from `./mock-provider`
- Produces:
  - `function getFaxProvider(): FaxProvider` — `process.env.FAX_PROVIDER` 보고 반환. 기본/`mock` → 싱글턴 `MockProvider`. 미지원 값 → throw.

- [ ] **Step 1: 실패하는 테스트 작성**

`lib/fax/index.test.ts`:
```typescript
import { describe, it, expect, afterEach } from "vitest";
import { getFaxProvider } from "./index";
import { MockProvider } from "./mock-provider";

afterEach(() => { delete process.env.FAX_PROVIDER; });

describe("getFaxProvider", () => {
  it("defaults to MockProvider", () => {
    expect(getFaxProvider()).toBeInstanceOf(MockProvider);
  });
  it("returns MockProvider for FAX_PROVIDER=mock", () => {
    process.env.FAX_PROVIDER = "mock";
    expect(getFaxProvider()).toBeInstanceOf(MockProvider);
  });
  it("returns the same singleton instance", () => {
    expect(getFaxProvider()).toBe(getFaxProvider());
  });
  it("throws on unknown provider", () => {
    process.env.FAX_PROVIDER = "unknown-x";
    expect(() => getFaxProvider()).toThrow();
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npm test -- lib/fax/index.test.ts`
Expected: FAIL.

- [ ] **Step 3: 최소 구현**

`lib/fax/index.ts`:
```typescript
import type { FaxProvider } from "./types";
import { MockProvider } from "./mock-provider";

const globalForFax = globalThis as unknown as { __mockProvider?: MockProvider };

export function getFaxProvider(): FaxProvider {
  const name = process.env.FAX_PROVIDER ?? "mock";
  if (name === "mock") {
    globalForFax.__mockProvider ??= new MockProvider();
    return globalForFax.__mockProvider;
  }
  throw new Error(`지원하지 않는 FAX_PROVIDER 값입니다: ${name}`);
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npm test -- lib/fax/index.test.ts`
Expected: PASS.

- [ ] **Step 5: 커밋**

```bash
git add lib/fax/index.ts lib/fax/index.test.ts
git commit -m "feat: add env-based fax provider selector"
```

---

## Task 6: 텍스트 → PDF 변환

**Files:**
- Create: `lib/text-to-pdf.ts`, `lib/text-to-pdf.test.ts`, `assets/fonts/NanumGothic.ttf`

**Interfaces:**
- Consumes: 없음 (pdf-lib, @pdf-lib/fontkit)
- Produces:
  - `async function textToPdf(text: string): Promise<Buffer>` — 한글 폰트 임베딩된 A4 PDF Buffer 반환. 긴 텍스트는 줄바꿈/페이지 넘김 처리.

- [ ] **Step 1: 한글 폰트 준비**

나눔고딕 TTF를 `assets/fonts/NanumGothic.ttf` 에 배치한다. 획득 방법:

Run:
```bash
mkdir -p assets/fonts
curl -L -o assets/fonts/NanumGothic.ttf \
  "https://github.com/googlefonts/nanum-gothic/raw/main/fonts/ttf/NanumGothic-Regular.ttf"
```
Expected: 파일 크기 > 1MB.

검증 Run: `ls -la assets/fonts/NanumGothic.ttf`
Expected: 수 MB 크기의 파일 존재. (0바이트면 URL 실패 — 다른 미러에서 나눔고딕 Regular TTF를 받아 같은 경로에 둔다.)

- [ ] **Step 2: 실패하는 테스트 작성**

`lib/text-to-pdf.test.ts`:
```typescript
import { describe, it, expect } from "vitest";
import { textToPdf } from "./text-to-pdf";

describe("textToPdf", () => {
  it("produces a non-empty PDF buffer starting with %PDF", async () => {
    const buf = await textToPdf("안녕하세요, 팩스 테스트입니다.");
    expect(buf.length).toBeGreaterThan(1000);
    expect(buf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });

  it("handles long multi-line korean text without throwing", async () => {
    const long = Array.from({ length: 200 }, (_, i) => `${i}번째 줄 가나다라마바사`).join("\n");
    const buf = await textToPdf(long);
    expect(buf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });

  it("handles empty text", async () => {
    const buf = await textToPdf("");
    expect(buf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  });
});
```

- [ ] **Step 3: 테스트 실패 확인**

Run: `npm test -- lib/text-to-pdf.test.ts`
Expected: FAIL.

- [ ] **Step 4: 최소 구현**

`lib/text-to-pdf.ts`:
```typescript
import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";

const FONT_PATH = path.join(process.cwd(), "assets/fonts/NanumGothic.ttf");

const PAGE_WIDTH = 595.28; // A4 pt
const PAGE_HEIGHT = 841.89;
const MARGIN = 50;
const FONT_SIZE = 12;
const LINE_HEIGHT = 18;

function wrapLine(line: string, maxChars: number): string[] {
  if (line.length === 0) return [""];
  const out: string[] = [];
  for (let i = 0; i < line.length; i += maxChars) {
    out.push(line.slice(i, i + maxChars));
  }
  return out;
}

export async function textToPdf(text: string): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fontBytes = await readFile(FONT_PATH);
  const font = await doc.embedFont(fontBytes);

  const usableWidth = PAGE_WIDTH - MARGIN * 2;
  const maxChars = Math.floor(usableWidth / (FONT_SIZE * 0.6));
  const linesPerPage = Math.floor((PAGE_HEIGHT - MARGIN * 2) / LINE_HEIGHT);

  const rawLines = text.split("\n");
  const wrapped: string[] = [];
  for (const l of rawLines) wrapped.push(...wrapLine(l, Math.max(1, maxChars)));
  if (wrapped.length === 0) wrapped.push("");

  let page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;
  let lineOnPage = 0;

  for (const line of wrapped) {
    if (lineOnPage >= linesPerPage) {
      page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
      y = PAGE_HEIGHT - MARGIN;
      lineOnPage = 0;
    }
    page.drawText(line, { x: MARGIN, y, size: FONT_SIZE, font, color: rgb(0, 0, 0) });
    y -= LINE_HEIGHT;
    lineOnPage += 1;
  }

  const bytes = await doc.save();
  return Buffer.from(bytes);
}
```

- [ ] **Step 5: 테스트 통과 확인**

Run: `npm test -- lib/text-to-pdf.test.ts`
Expected: PASS.

- [ ] **Step 6: 커밋**

```bash
git add lib/text-to-pdf.ts lib/text-to-pdf.test.ts assets/fonts/NanumGothic.ttf
git commit -m "feat: add korean text-to-pdf conversion"
```

---

## Task 7: API Route — 전송 시작 & 상태 조회

**Files:**
- Create: `app/api/fax/route.ts`, `app/api/fax/[id]/route.ts`, `app/api/fax/route.test.ts`

**Interfaces:**
- Consumes: `validateFaxNumber`, `validateFile` from `lib/validation`; `textToPdf` from `lib/text-to-pdf`; `getFaxProvider` from `lib/fax`; `createJob`, `getJob`, `updateJob` from `lib/store`; types from `lib/fax/types`.
- Produces:
  - `POST /api/fax` — `multipart/form-data`. 필드: `to`(필수), `mode`(`file`|`text`), `file`(mode=file), `text`(mode=text). 성공 시 `201 { jobId }`. 검증 실패 시 `400 { error }`.
  - `GET /api/fax/:id` — `200 { status, reason? }`. 없는 id는 `404 { error }`.
  - 두 route 모두 `export const runtime = 'nodejs'`.
  - POST 핸들러를 테스트 가능하도록 `handleFaxPost(form: FormData): Promise<{ status: number; body: unknown }>` 순수 함수로 분리하고 route는 이를 감싼다.

- [ ] **Step 1: 실패하는 테스트 작성 (핸들러 로직)**

`app/api/fax/route.test.ts`:
```typescript
import { describe, it, expect } from "vitest";
import { handleFaxPost } from "./route";

function formWith(fields: Record<string, string>, file?: { name: string; type: string; bytes: Uint8Array }) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  if (file) fd.set("file", new File([file.bytes], file.name, { type: file.type }));
  return fd;
}

describe("handleFaxPost", () => {
  it("rejects missing fax number", async () => {
    const res = await handleFaxPost(formWith({ mode: "text", text: "hi" }));
    expect(res.status).toBe(400);
  });

  it("rejects invalid fax number", async () => {
    const res = await handleFaxPost(formWith({ to: "abc", mode: "text", text: "hi" }));
    expect(res.status).toBe(400);
  });

  it("accepts text mode and returns jobId", async () => {
    const res = await handleFaxPost(formWith({ to: "02-1234-5678", mode: "text", text: "안녕" }));
    expect(res.status).toBe(201);
    expect((res.body as { jobId: string }).jobId).toBeTruthy();
  });

  it("rejects text mode with empty text", async () => {
    const res = await handleFaxPost(formWith({ to: "02-1234-5678", mode: "text", text: "" }));
    expect(res.status).toBe(400);
  });

  it("rejects file mode with disallowed type", async () => {
    const res = await handleFaxPost(
      formWith({ to: "02-1234-5678", mode: "file" }, { name: "a.txt", type: "text/plain", bytes: new Uint8Array([1, 2]) })
    );
    expect(res.status).toBe(400);
  });

  it("accepts file mode with pdf and returns jobId", async () => {
    const res = await handleFaxPost(
      formWith({ to: "02-1234-5678", mode: "file" }, { name: "a.pdf", type: "application/pdf", bytes: new Uint8Array([37, 80, 68, 70]) })
    );
    expect(res.status).toBe(201);
    expect((res.body as { jobId: string }).jobId).toBeTruthy();
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npm test -- app/api/fax/route.test.ts`
Expected: FAIL.

- [ ] **Step 3: POST route 구현**

`app/api/fax/route.ts`:
```typescript
import { NextRequest, NextResponse } from "next/server";
import { validateFaxNumber, validateFile } from "@/lib/validation";
import { textToPdf } from "@/lib/text-to-pdf";
import { getFaxProvider } from "@/lib/fax";
import { createJob } from "@/lib/store";

export const runtime = "nodejs";

export async function handleFaxPost(
  form: FormData
): Promise<{ status: number; body: unknown }> {
  const to = String(form.get("to") ?? "");
  const numberCheck = validateFaxNumber(to);
  if (!numberCheck.ok) return { status: 400, body: { error: numberCheck.error } };

  const mode = String(form.get("mode") ?? "file");
  let fileBuf: Buffer;
  let filename: string;

  if (mode === "text") {
    const text = String(form.get("text") ?? "");
    if (text.trim().length === 0) {
      return { status: 400, body: { error: "보낼 텍스트를 입력해주세요." } };
    }
    fileBuf = await textToPdf(text);
    filename = "document.pdf";
  } else {
    const file = form.get("file");
    if (!(file instanceof File)) {
      return { status: 400, body: { error: "보낼 파일을 선택해주세요." } };
    }
    const fileCheck = validateFile({ type: file.type, size: file.size });
    if (!fileCheck.ok) return { status: 400, body: { error: fileCheck.error } };
    fileBuf = Buffer.from(await file.arrayBuffer());
    filename = file.name;
  }

  const provider = getFaxProvider();
  const { jobId } = await provider.send({ to: numberCheck.value, file: fileBuf, filename });
  createJob({ jobId, to: numberCheck.value, status: "sending", createdAt: Date.now() });
  return { status: 201, body: { jobId } };
}

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const { status, body } = await handleFaxPost(form);
    return NextResponse.json(body, { status });
  } catch (err) {
    return NextResponse.json(
      { error: "전송 처리 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
```

- [ ] **Step 4: GET status route 구현**

`app/api/fax/[id]/route.ts`:
```typescript
import { NextResponse } from "next/server";
import { getFaxProvider } from "@/lib/fax";
import { getJob, updateJob } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const job = getJob(id);
  if (!job) {
    return NextResponse.json({ error: "존재하지 않는 전송입니다." }, { status: 404 });
  }
  const provider = getFaxProvider();
  const status = await provider.getStatus(id);
  updateJob(id, { status: status.status, reason: status.reason });
  return NextResponse.json({ status: status.status, reason: status.reason });
}
```

- [ ] **Step 5: 테스트 통과 확인**

Run: `npm test -- app/api/fax/route.test.ts`
Expected: PASS.

주의: 테스트에서 `handleFaxPost`가 실제 `getFaxProvider()`(Mock 싱글턴)와 `textToPdf`(폰트 파일 필요)를 호출하므로 Task 6의 폰트 파일이 존재해야 한다.

- [ ] **Step 6: 커밋**

```bash
git add app/api/fax/route.ts "app/api/fax/[id]/route.ts" app/api/fax/route.test.ts
git commit -m "feat: add fax send and status API routes"
```

---

## Task 8: 프론트엔드 UI (폼 + 상태 폴링)

**Files:**
- Create: `components/FaxForm.tsx`, `components/FileDropzone.tsx`, `components/StatusPanel.tsx`, `components/FaxForm.test.tsx`
- Modify: `app/page.tsx` (임시 내용 교체)

**Interfaces:**
- Consumes: `POST /api/fax`, `GET /api/fax/:id`
- Produces: 클라이언트 컴포넌트. `FaxForm`이 상태 관리 및 제출/폴링 오케스트레이션, `FileDropzone`은 파일 선택, `StatusPanel`은 상태 표시.

- [ ] **Step 1: FileDropzone 구현 (프레젠테이션)**

`components/FileDropzone.tsx`:
```tsx
"use client";
import { useRef, useState } from "react";

export function FileDropzone({
  file,
  onFile,
}: {
  file: File | null;
  onFile: (f: File | null) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const f = e.dataTransfer.files?.[0] ?? null;
        onFile(f);
      }}
      style={{
        border: `2px dashed ${dragging ? "#2563eb" : "#c9ced6"}`,
        borderRadius: 8,
        padding: 24,
        textAlign: "center",
        cursor: "pointer",
        background: "#fff",
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        hidden
        onChange={(e) => onFile(e.target.files?.[0] ?? null)}
      />
      {file ? <span>📄 {file.name}</span> : <span>📎 PDF/이미지를 드래그하거나 클릭해 선택</span>}
    </div>
  );
}
```

- [ ] **Step 2: StatusPanel 구현 (프레젠테이션)**

`components/StatusPanel.tsx`:
```tsx
"use client";
import type { FaxStatus } from "@/lib/fax/types";

export function StatusPanel({ status, reason }: { status: FaxStatus | null; reason?: string }) {
  if (!status) return null;
  const map: Record<FaxStatus, string> = {
    pending: "⏳ 대기 중...",
    sending: "⏳ 전송 중...",
    success: "✅ 전송 성공",
    failed: `❌ 전송 실패${reason ? ` — ${reason}` : ""}`,
  };
  return (
    <div style={{ marginTop: 16, padding: 12, borderRadius: 8, background: "#fff" }} role="status">
      {map[status]}
    </div>
  );
}
```

- [ ] **Step 3: FaxForm 실패 테스트 작성**

`components/FaxForm.test.tsx`:
```tsx
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { FaxForm } from "./FaxForm";

beforeEach(() => { vi.restoreAllMocks(); });
afterEach(() => { vi.restoreAllMocks(); });

describe("FaxForm", () => {
  it("shows validation error for empty number on submit", async () => {
    render(<FaxForm />);
    fireEvent.click(screen.getByText("텍스트"));
    fireEvent.click(screen.getByRole("button", { name: "팩스 보내기" }));
    await waitFor(() => expect(screen.getByText(/팩스번호/)).toBeInTheDocument());
  });

  it("submits text mode and polls until success", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ jobId: "j1" }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ status: "success" }) });
    vi.stubGlobal("fetch", fetchMock);

    render(<FaxForm />);
    fireEvent.click(screen.getByText("텍스트"));
    fireEvent.change(screen.getByPlaceholderText("받는 팩스번호"), { target: { value: "02-1234-5678" } });
    fireEvent.change(screen.getByPlaceholderText("보낼 내용을 입력하세요"), { target: { value: "안녕" } });
    fireEvent.click(screen.getByRole("button", { name: "팩스 보내기" }));

    await waitFor(() => expect(screen.getByText(/전송 성공/)).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith("/api/fax", expect.objectContaining({ method: "POST" }));
  });
});
```

- [ ] **Step 4: 테스트 실패 확인**

Run: `npm test -- components/FaxForm.test.tsx`
Expected: FAIL.

- [ ] **Step 5: FaxForm 구현**

`components/FaxForm.tsx`:
```tsx
"use client";
import { useRef, useState } from "react";
import { FileDropzone } from "./FileDropzone";
import { StatusPanel } from "./StatusPanel";
import type { FaxStatus } from "@/lib/fax/types";

type Mode = "file" | "text";

export function FaxForm() {
  const [to, setTo] = useState("");
  const [mode, setMode] = useState<Mode>("file");
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<FaxStatus | null>(null);
  const [reason, setReason] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function stopPolling() {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  }

  function poll(jobId: string) {
    stopPolling();
    pollRef.current = setInterval(async () => {
      const res = await fetch(`/api/fax/${jobId}`);
      if (!res.ok) return;
      const data: { status: FaxStatus; reason?: string } = await res.json();
      setStatus(data.status);
      setReason(data.reason);
      if (data.status === "success" || data.status === "failed") {
        stopPolling();
        setSending(false);
      }
    }, 1500);
  }

  async function onSubmit() {
    setError(null);
    if (to.replace(/\D/g, "").length < 8) { setError("올바른 팩스번호를 입력해주세요."); return; }
    if (mode === "file" && !file) { setError("보낼 파일을 선택해주세요."); return; }
    if (mode === "text" && text.trim().length === 0) { setError("보낼 텍스트를 입력해주세요."); return; }

    const fd = new FormData();
    fd.set("to", to);
    fd.set("mode", mode);
    if (mode === "file" && file) fd.set("file", file);
    if (mode === "text") fd.set("text", text);

    setSending(true);
    setStatus("sending");
    setReason(undefined);
    try {
      const res = await fetch("/api/fax", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "전송에 실패했습니다."); setSending(false); setStatus(null); return; }
      poll(data.jobId);
    } catch {
      setError("네트워크 오류가 발생했습니다."); setSending(false); setStatus(null);
    }
  }

  return (
    <div style={{ maxWidth: 480, margin: "40px auto", padding: 24 }}>
      <h1 style={{ fontSize: 22 }}>📠 인터넷 팩스 보내기</h1>

      <input
        placeholder="받는 팩스번호"
        value={to}
        onChange={(e) => setTo(e.target.value)}
        style={{ width: "100%", padding: 10, marginTop: 16, borderRadius: 8, border: "1px solid #c9ced6" }}
      />

      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button type="button" onClick={() => setMode("file")} aria-pressed={mode === "file"}
          style={{ flex: 1, padding: 8, background: mode === "file" ? "#2563eb" : "#e5e7eb", color: mode === "file" ? "#fff" : "#000", border: "none", borderRadius: 8 }}>파일</button>
        <button type="button" onClick={() => setMode("text")} aria-pressed={mode === "text"}
          style={{ flex: 1, padding: 8, background: mode === "text" ? "#2563eb" : "#e5e7eb", color: mode === "text" ? "#fff" : "#000", border: "none", borderRadius: 8 }}>텍스트</button>
      </div>

      <div style={{ marginTop: 12 }}>
        {mode === "file" ? (
          <FileDropzone file={file} onFile={setFile} />
        ) : (
          <textarea placeholder="보낼 내용을 입력하세요" value={text} onChange={(e) => setText(e.target.value)}
            rows={8} style={{ width: "100%", padding: 10, borderRadius: 8, border: "1px solid #c9ced6" }} />
        )}
      </div>

      {error && <div style={{ color: "#dc2626", marginTop: 12 }} role="alert">{error}</div>}

      <button type="button" onClick={onSubmit} disabled={sending}
        style={{ width: "100%", padding: 12, marginTop: 16, background: sending ? "#9ca3af" : "#111827", color: "#fff", border: "none", borderRadius: 8, cursor: sending ? "default" : "pointer" }}>
        {sending ? "전송 중..." : "팩스 보내기"}
      </button>

      <StatusPanel status={status} reason={reason} />
    </div>
  );
}
```

- [ ] **Step 6: page.tsx 교체**

`app/page.tsx`:
```tsx
import { FaxForm } from "@/components/FaxForm";

export default function Home() {
  return (
    <main>
      <FaxForm />
    </main>
  );
}
```

- [ ] **Step 7: 테스트 통과 확인**

Run: `npm test -- components/FaxForm.test.tsx`
Expected: PASS.

- [ ] **Step 8: 커밋**

```bash
git add components/ app/page.tsx
git commit -m "feat: add fax form UI with status polling"
```

---

## Task 9: 통합 확인 & 환경변수 문서화

**Files:**
- Create: `.env.example`, `README.md`

**Interfaces:**
- Consumes: 전체
- Produces: 실행/전환 방법 문서.

- [ ] **Step 1: 전체 테스트 통과 확인**

Run: `npm test`
Expected: 모든 테스트 PASS.

- [ ] **Step 2: 프로덕션 빌드 확인**

Run: `npm run build`
Expected: 빌드 성공.

- [ ] **Step 3: 개발 서버 수동 확인**

Run: `npm run dev` 후 브라우저에서 `http://localhost:3000` 접속.
확인 항목:
- 텍스트 모드로 "02-1234-5678" + 아무 텍스트 전송 → 몇 초 뒤 "✅ 전송 성공"(간헐적으로 실패 표시될 수 있음, 정상).
- PDF 파일 업로드 → jobId 발급 후 상태 전이.
- 잘못된 번호 입력 → 한국어 에러 메시지.

- [ ] **Step 4: .env.example 과 README 작성**

`.env.example`:
```
# 팩스 전송 업체 선택 (미설정 시 mock)
FAX_PROVIDER=mock
```

`README.md`:
```markdown
# iFax — 인터넷 팩스 보내기

파일(PDF/이미지) 또는 텍스트를 국내 팩스로 전송하는 웹앱. 기본은 실제 전송 없이 동작하는 Mock 모드.

## 실행
\`\`\`bash
npm install
npm run dev   # http://localhost:3000
\`\`\`

## 테스트
\`\`\`bash
npm test
\`\`\`

## 실제 팩스 업체 연결 (향후)
1. `lib/fax/types.ts`의 `FaxProvider` 인터페이스를 구현한 `lib/fax/<업체>-provider.ts` 추가
2. `lib/fax/index.ts`의 `getFaxProvider()`에 분기 추가
3. `.env`에 `FAX_PROVIDER=<업체>` 및 업체 API 키 설정
\`\`\`
```

- [ ] **Step 5: 커밋**

```bash
git add .env.example README.md
git commit -m "docs: add env example and README"
```

---

## Self-Review 결과

- **Spec 커버리지:** 개요/비목표(설계에서 제외 명시) → Global Constraints & Task 범위 반영. 아키텍처 → Task 1~7. 화면/흐름 → Task 8. 파일 구조 → 전 Task. 데이터 흐름 → Task 7. 텍스트→PDF(한글) → Task 6. 테스트(TDD) → 각 Task. 누락 없음.
- **플레이스홀더:** 모든 코드/명령/기대 출력 구체화됨. TODO/TBD 없음.
- **타입 일관성:** `FaxStatus`, `FaxProvider.send/getStatus`, `FaxSendInput`, `createJob/getJob/updateJob`, `getFaxProvider`, `textToPdf`, `validateFaxNumber/validateFile`, `handleFaxPost` 시그니처가 정의 Task와 소비 Task 간 일치.
- **주의(실행 시 리스크):** Task 6 폰트 다운로드 URL이 죽으면 대체 미러 필요(단계에 명시). Task 8 프론트 테스트는 jsdom + fetch stub 기준.
