# 이메일 전송 채널 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 기존 팩스 앱에 "이메일로 보내기" 채널을 추가한다 — 문서 페이지를 이미지로 렌더해 메일 본문에 인라인으로 보이게(팩스처럼) 하고 원본을 첨부하며, Resend로 실제 발송한다.

**Architecture:** `POST /api/send`가 `channel`(fax|email)로 분기한다. 문서 준비(텍스트→PDF, 파일 검증)는 공용 `readDocument()`로 뽑는다. 이메일 경로는 문서를 `toPageImages()`로 PNG 배열로 만들고, `composeEmail()`로 CID 인라인 HTML을 구성해 `EmailProvider`(mock|resend)로 보낸다. 두 채널은 같은 job 저장소와 `GET /api/status/[id]` 폴링을 공유한다.

**Tech Stack:** Next.js 15, TypeScript, Resend(이메일), pdf-to-img(PDF→PNG, 내부적으로 pdfjs-dist + @napi-rs/canvas), pdf-lib(텍스트→PDF, 테스트 픽스처), Vitest.

## Global Constraints

- Node.js 22. 모든 API Route는 `export const runtime = "nodejs"`.
- 모든 사용자 노출 문자열은 한국어.
- 채널 값은 정확히 `"fax" | "email"`. 상태 값은 `"pending" | "sending" | "success" | "failed"`.
- 이메일 상한: 제목 200자, 메시지 2,000자, PDF 최대 20페이지, 첨부 총 20MB. 파일 MIME: application/pdf, image/jpeg, image/png, 10MB(기존).
- 환경변수: `EMAIL_PROVIDER` 기본 `mock`; `resend`일 때 `RESEND_API_KEY`·`EMAIL_FROM` 필요. `FAX_PROVIDER` 기본 `mock`(기존).
- 팩스 경로 동작/응답은 회귀 없이 유지(엔드포인트 경로만 `/api/send`·`/api/status`로 이동).
- 래스터화 native 모듈(@napi-rs/canvas via pdf-to-img)은 `node:22-alpine`(arm64)에서 동작해야 함 — Task 3에서 컨테이너로 조기 검증.

---

## Task 1: 의존성 추가 + 이메일 검증 유틸

**Files:**
- Modify: `package.json`
- Modify: `lib/validation.ts`
- Test: `lib/validation.test.ts` (append)

**Interfaces:**
- Consumes: 없음
- Produces:
  - `MAX_SUBJECT_LENGTH = 200`, `MAX_MESSAGE_LENGTH = 2000`, `MAX_EMAIL_PAGES = 20`, `MAX_EMAIL_ATTACHMENT_BYTES = 20*1024*1024`
  - `validateEmail(raw: string): { ok: true; value: string } | { ok: false; error: string }`

- [ ] **Step 1: 의존성 설치**

Run:
```bash
npm install resend pdf-to-img
```
Expected: 에러 없이 설치. `pdf-to-img`가 `pdfjs-dist`·`@napi-rs/canvas`를 함께 가져온다.

Run: `node -e "require('pdf-to-img');require('resend');console.log('ok')"`
Expected: `ok` (모듈 로드 확인 — CJS require가 실패해도 다음 스텝의 ESM import 테스트로 검증되므로, 실패 시 무시하고 진행).

- [ ] **Step 2: 실패하는 테스트 작성 (validation.test.ts 끝에 추가)**

```typescript
import {
  validateEmail,
  MAX_SUBJECT_LENGTH,
  MAX_MESSAGE_LENGTH,
  MAX_EMAIL_PAGES,
  MAX_EMAIL_ATTACHMENT_BYTES,
} from "./validation";

describe("validateEmail", () => {
  it("accepts a normal address", () => {
    expect(validateEmail("someone@example.com")).toEqual({ ok: true, value: "someone@example.com" });
  });
  it("trims surrounding whitespace", () => {
    expect(validateEmail("  a@b.co ")).toEqual({ ok: true, value: "a@b.co" });
  });
  it("rejects empty", () => {
    expect(validateEmail("").ok).toBe(false);
  });
  it("rejects missing @ or domain", () => {
    expect(validateEmail("nope").ok).toBe(false);
    expect(validateEmail("a@b").ok).toBe(false);
    expect(validateEmail("a b@c.com").ok).toBe(false);
  });
});

describe("email constants", () => {
  it("are the agreed limits", () => {
    expect(MAX_SUBJECT_LENGTH).toBe(200);
    expect(MAX_MESSAGE_LENGTH).toBe(2000);
    expect(MAX_EMAIL_PAGES).toBe(20);
    expect(MAX_EMAIL_ATTACHMENT_BYTES).toBe(20 * 1024 * 1024);
  });
});
```

- [ ] **Step 3: 테스트 실패 확인**

Run: `npm test -- lib/validation.test.ts`
Expected: FAIL (validateEmail/상수 없음).

- [ ] **Step 4: 구현 (lib/validation.ts 끝에 추가)**

```typescript
export const MAX_SUBJECT_LENGTH = 200;
export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_EMAIL_PAGES = 20;
export const MAX_EMAIL_ATTACHMENT_BYTES = 20 * 1024 * 1024;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(
  raw: string
): { ok: true; value: string } | { ok: false; error: string } {
  const value = raw.trim();
  if (value.length === 0) return { ok: false, error: "받는 사람 이메일을 입력해주세요." };
  if (!EMAIL_RE.test(value)) return { ok: false, error: "올바른 이메일 주소가 아닙니다." };
  return { ok: true, value };
}
```

- [ ] **Step 5: 테스트 통과 확인**

Run: `npm test -- lib/validation.test.ts`
Expected: PASS (기존 + 신규 전부).

- [ ] **Step 6: 커밋**

```bash
git add package.json package-lock.json lib/validation.ts lib/validation.test.ts
git commit -m "feat: add email deps and email validation utils"
```

---

## Task 2: job에 channel 추가 + 저장소 일반화

**Files:**
- Modify: `lib/fax/types.ts`
- Modify: `lib/store.ts`
- Modify: `lib/store.test.ts`
- Modify: `lib/fax/handle-fax-post.ts`

**Interfaces:**
- Consumes: `FaxStatus` from `lib/fax/types`
- Produces:
  - `type Channel = "fax" | "email"`
  - `interface DeliveryJob { jobId: string; channel: Channel; to: string; status: FaxStatus; reason?: string; createdAt: number }` (기존 `FaxJob` 대체)
  - `createJob(job: DeliveryJob)`, `getJob(id): DeliveryJob | undefined` (시그니처 갱신)

- [ ] **Step 1: types.ts 수정 — Channel 추가, FaxJob→DeliveryJob**

`lib/fax/types.ts`의 `FaxJob` 인터페이스를 아래로 교체(파일의 다른 타입은 유지):
```typescript
export type Channel = "fax" | "email";

export interface DeliveryJob {
  jobId: string;
  channel: Channel;
  to: string;
  status: FaxStatus;
  reason?: string;
  createdAt: number;
}
```

- [ ] **Step 2: store.ts 수정 — DeliveryJob 사용**

`lib/store.ts`에서 `FaxJob`을 `DeliveryJob`으로 교체:
```typescript
import type { DeliveryJob } from "./fax/types";

const globalForStore = globalThis as unknown as { __faxJobs?: Map<string, DeliveryJob> };
const jobs: Map<string, DeliveryJob> = globalForStore.__faxJobs ?? new Map();
globalForStore.__faxJobs = jobs;

export function createJob(job: DeliveryJob): void {
  jobs.set(job.jobId, job);
}

export function getJob(jobId: string): DeliveryJob | undefined {
  return jobs.get(jobId);
}

export function updateJob(
  jobId: string,
  patch: Partial<Pick<DeliveryJob, "status" | "reason">>
): void {
  const existing = jobs.get(jobId);
  if (!existing) return;
  jobs.set(jobId, { ...existing, ...patch });
}
```

- [ ] **Step 3: store.test.ts 픽스처에 channel 추가**

`lib/store.test.ts`의 각 `createJob({...})` 호출에 `channel: "fax"`를 추가한다. 예:
```typescript
createJob({ jobId: "j1", channel: "fax", to: "0212345678", status: "sending", createdAt: 1 });
```
세 곳(j1, j2 생성 부분) 모두 동일하게 `channel: "fax"` 삽입.

- [ ] **Step 4: handle-fax-post.ts의 createJob에 channel 추가**

`lib/fax/handle-fax-post.ts`의 createJob 호출을 교체:
```typescript
  createJob({ jobId, channel: "fax", to: numberCheck.value, status: "sending", createdAt: Date.now() });
```

- [ ] **Step 5: 타입체크 + 전체 테스트**

Run: `npx tsc --noEmit`
Expected: 에러 없음.

Run: `npm test`
Expected: 전체 PASS(회귀 없음).

- [ ] **Step 6: 커밋**

```bash
git add lib/fax/types.ts lib/store.ts lib/store.test.ts lib/fax/handle-fax-post.ts
git commit -m "feat: add channel to delivery jobs, generalize store"
```

---

## Task 3: PDF/이미지 → 페이지 PNG 래스터화 (+ alpine 검증)

**Files:**
- Create: `lib/render/page-images.ts`
- Test: `lib/render/page-images.test.ts`

**Interfaces:**
- Consumes: `pdf` from `pdf-to-img`
- Produces:
  - `class PageLimitError extends Error`
  - `interface PageImageInput { kind: "pdf" | "image"; bytes: Buffer }`
  - `toPageImages(input: PageImageInput, maxPages: number): Promise<Buffer[]>` — PDF는 페이지별 PNG 배열, 이미지는 `[bytes]`. 페이지 수 > maxPages면 `PageLimitError`.

- [ ] **Step 1: 실패하는 테스트 작성**

`lib/render/page-images.test.ts`:
```typescript
// @vitest-environment node
import { describe, it, expect } from "vitest";
import { PDFDocument } from "pdf-lib";
import { toPageImages, PageLimitError } from "./page-images";

async function makePdf(pages: number): Promise<Buffer> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage([300, 400]);
    p.drawText(`page ${i + 1}`, { x: 20, y: 360, size: 20 });
  }
  return Buffer.from(await doc.save());
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);

describe("toPageImages", () => {
  it("renders each PDF page to a PNG buffer", async () => {
    const pdf = await makePdf(2);
    const imgs = await toPageImages({ kind: "pdf", bytes: pdf }, 20);
    expect(imgs).toHaveLength(2);
    for (const img of imgs) {
      expect(img.length).toBeGreaterThan(100);
      expect(img.subarray(0, 4).equals(PNG_SIG)).toBe(true);
    }
  }, 30000);

  it("passes an image input straight through as one page", async () => {
    const fake = Buffer.from([1, 2, 3, 4]);
    const imgs = await toPageImages({ kind: "image", bytes: fake }, 20);
    expect(imgs).toEqual([fake]);
  });

  it("throws PageLimitError when the PDF exceeds maxPages", async () => {
    const pdf = await makePdf(3);
    await expect(toPageImages({ kind: "pdf", bytes: pdf }, 2)).rejects.toBeInstanceOf(PageLimitError);
  }, 30000);
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npm test -- lib/render/page-images.test.ts`
Expected: FAIL (모듈 없음).

- [ ] **Step 3: 구현**

`lib/render/page-images.ts`:
```typescript
import { pdf } from "pdf-to-img";

export class PageLimitError extends Error {}

export interface PageImageInput {
  kind: "pdf" | "image";
  bytes: Buffer;
}

// scale 2 ~= 144 DPI 상당. 메일 용량과 가독성의 절충.
export async function toPageImages(
  input: PageImageInput,
  maxPages: number
): Promise<Buffer[]> {
  if (input.kind === "image") return [input.bytes];

  const doc = await pdf(input.bytes, { scale: 2 });
  if (doc.length > maxPages) {
    throw new PageLimitError(`페이지 수 초과: ${doc.length} > ${maxPages}`);
  }
  const out: Buffer[] = [];
  for await (const page of doc) {
    out.push(page as Buffer);
  }
  return out;
}
```

- [ ] **Step 4: 호스트 테스트 통과 확인**

Run: `npm test -- lib/render/page-images.test.ts`
Expected: PASS (3 tests). 최초 실행은 pdfjs/canvas 로딩으로 수 초 걸릴 수 있음.

- [ ] **Step 5: alpine(arm64) 컨테이너에서 native 모듈 검증 (리스크 조기 차단)**

Run:
```bash
docker run --rm -v "$PWD":/app -w /app node:22-alpine sh -c \
  "apk add --no-cache libc6-compat >/dev/null 2>&1; npm rebuild @napi-rs/canvas >/dev/null 2>&1; npx vitest run lib/render/page-images.test.ts"
```
Expected: 컨테이너 안에서 3 tests PASS. 만약 `@napi-rs/canvas` musl 로딩 오류가 나면, 필요한 apk 패키지(예: `libc6-compat`)를 찾아 명령에 추가하고 **정확히 무엇이 필요했는지 리포트에 기록**한다(Task 9 Dockerfile에 반영). 그래도 안 되면 상태를 BLOCKED로 보고.

- [ ] **Step 6: 커밋**

```bash
git add lib/render/page-images.ts lib/render/page-images.test.ts
git commit -m "feat: rasterize PDF/image documents to page PNGs"
```

---

## Task 4: 이메일 HTML 본문 구성 (CID 인라인)

**Files:**
- Create: `lib/email/compose.ts`
- Test: `lib/email/compose.test.ts`

**Interfaces:**
- Consumes: 없음
- Produces:
  - `interface InlineImage { cid: string; content: Buffer; filename: string }`
  - `interface ComposedEmail { html: string; inlineImages: InlineImage[] }`
  - `composeEmail(pageImages: Buffer[], message?: string): ComposedEmail`

- [ ] **Step 1: 실패하는 테스트 작성**

`lib/email/compose.test.ts`:
```typescript
import { describe, it, expect } from "vitest";
import { composeEmail } from "./compose";

describe("composeEmail", () => {
  it("creates one inline image + cid img tag per page", () => {
    const pages = [Buffer.from("a"), Buffer.from("b")];
    const { html, inlineImages } = composeEmail(pages);
    expect(inlineImages).toHaveLength(2);
    expect(inlineImages[0].cid).toBe("page-1");
    expect(inlineImages[1].cid).toBe("page-2");
    expect(html).toContain('src="cid:page-1"');
    expect(html).toContain('src="cid:page-2"');
  });

  it("includes the message when provided, HTML-escaped", () => {
    const { html } = composeEmail([Buffer.from("a")], "hi <b>&");
    expect(html).toContain("hi &lt;b&gt;&amp;");
  });

  it("omits the message block when empty", () => {
    const { html } = composeEmail([Buffer.from("a")]);
    expect(html).not.toContain("<p");
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npm test -- lib/email/compose.test.ts`
Expected: FAIL.

- [ ] **Step 3: 구현**

`lib/email/compose.ts`:
```typescript
export interface InlineImage {
  cid: string;
  content: Buffer;
  filename: string;
}

export interface ComposedEmail {
  html: string;
  inlineImages: InlineImage[];
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function composeEmail(pageImages: Buffer[], message?: string): ComposedEmail {
  const inlineImages: InlineImage[] = pageImages.map((content, i) => ({
    cid: `page-${i + 1}`,
    content,
    filename: `page-${i + 1}.png`,
  }));

  const msg = message?.trim();
  const msgHtml = msg
    ? `<p style="font-family:sans-serif;font-size:14px;color:#222;margin:0 0 16px;">${escapeHtml(msg)}</p>`
    : "";

  const imgsHtml = inlineImages
    .map(
      (im) =>
        `<img src="cid:${im.cid}" alt="${im.cid}" style="display:block;max-width:100%;height:auto;margin:0 auto 8px;border:1px solid #e5e7eb;" />`
    )
    .join("\n");

  const html = `<div style="max-width:800px;margin:0 auto;padding:16px;background:#f5f6f8;">${msgHtml}${imgsHtml}</div>`;
  return { html, inlineImages };
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npm test -- lib/email/compose.test.ts`
Expected: PASS.

- [ ] **Step 5: 커밋**

```bash
git add lib/email/compose.ts lib/email/compose.test.ts
git commit -m "feat: compose inline-image email HTML with CID references"
```

---

## Task 5: EmailProvider 인터페이스 + Mock + 선택기

**Files:**
- Create: `lib/email/types.ts`, `lib/email/mock-provider.ts`, `lib/email/index.ts`
- Test: `lib/email/mock-provider.test.ts`, `lib/email/index.test.ts`

**Interfaces:**
- Consumes: 없음
- Produces:
  - `interface EmailAttachment { filename: string; content: Buffer; contentType: string }`
  - `interface EmailSendInput { to: string; subject: string; message?: string; pageImages: Buffer[]; attachment: EmailAttachment }`
  - `interface EmailSendResult { status: "success" | "failed"; reason?: string }`
  - `interface EmailProvider { send(input: EmailSendInput): Promise<EmailSendResult> }`
  - `class MockEmailProvider implements EmailProvider` (constructor `{ fail?: boolean }`)
  - `getEmailProvider(): EmailProvider` (env `EMAIL_PROVIDER`, 기본 mock 싱글턴)

- [ ] **Step 1: 타입 파일 작성 (테스트 불필요)**

`lib/email/types.ts`:
```typescript
export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

export interface EmailSendInput {
  to: string;
  subject: string;
  message?: string;
  pageImages: Buffer[];
  attachment: EmailAttachment;
}

export interface EmailSendResult {
  status: "success" | "failed";
  reason?: string;
}

export interface EmailProvider {
  send(input: EmailSendInput): Promise<EmailSendResult>;
}
```

- [ ] **Step 2: mock-provider 실패 테스트 작성**

`lib/email/mock-provider.test.ts`:
```typescript
import { describe, it, expect } from "vitest";
import { MockEmailProvider } from "./mock-provider";
import type { EmailSendInput } from "./types";

const input: EmailSendInput = {
  to: "a@b.com",
  subject: "제목",
  pageImages: [Buffer.from("x")],
  attachment: { filename: "d.pdf", content: Buffer.from("y"), contentType: "application/pdf" },
};

describe("MockEmailProvider", () => {
  it("returns success by default", async () => {
    expect(await new MockEmailProvider().send(input)).toEqual({ status: "success" });
  });
  it("returns failed with reason when constructed to fail", async () => {
    const r = await new MockEmailProvider({ fail: true }).send(input);
    expect(r.status).toBe("failed");
    expect(r.reason).toBeTruthy();
  });
});
```

- [ ] **Step 3: mock 실패 확인 → 구현 → 통과**

Run: `npm test -- lib/email/mock-provider.test.ts` → FAIL.

`lib/email/mock-provider.ts`:
```typescript
import type { EmailProvider, EmailSendInput, EmailSendResult } from "./types";

export class MockEmailProvider implements EmailProvider {
  private fail: boolean;
  constructor(opts: { fail?: boolean } = {}) {
    this.fail = opts.fail ?? false;
  }
  async send(_input: EmailSendInput): Promise<EmailSendResult> {
    if (this.fail) return { status: "failed", reason: "모의 발송 실패" };
    return { status: "success" };
  }
}
```

Run: `npm test -- lib/email/mock-provider.test.ts` → PASS.

- [ ] **Step 4: index 선택기 실패 테스트**

`lib/email/index.test.ts`:
```typescript
import { describe, it, expect, afterEach } from "vitest";
import { getEmailProvider } from "./index";
import { MockEmailProvider } from "./mock-provider";

afterEach(() => { delete process.env.EMAIL_PROVIDER; });

describe("getEmailProvider", () => {
  it("defaults to MockEmailProvider", () => {
    expect(getEmailProvider()).toBeInstanceOf(MockEmailProvider);
  });
  it("returns the same mock singleton", () => {
    expect(getEmailProvider()).toBe(getEmailProvider());
  });
  it("throws on unknown provider", () => {
    process.env.EMAIL_PROVIDER = "nope";
    expect(() => getEmailProvider()).toThrow();
  });
});
```

- [ ] **Step 5: index 실패 확인 → 구현 → 통과**

Run: `npm test -- lib/email/index.test.ts` → FAIL.

`lib/email/index.ts`:
```typescript
import type { EmailProvider } from "./types";
import { MockEmailProvider } from "./mock-provider";
import { ResendProvider } from "./resend-provider";

const g = globalThis as unknown as { __mockEmailProvider?: MockEmailProvider };

export function getEmailProvider(): EmailProvider {
  const name = process.env.EMAIL_PROVIDER ?? "mock";
  if (name === "mock") {
    g.__mockEmailProvider ??= new MockEmailProvider();
    return g.__mockEmailProvider;
  }
  if (name === "resend") {
    const key = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM;
    if (!key || !from) {
      throw new Error("RESEND_API_KEY 와 EMAIL_FROM 환경변수가 필요합니다.");
    }
    return new ResendProvider(key, from);
  }
  throw new Error(`지원하지 않는 EMAIL_PROVIDER 값입니다: ${name}`);
}
```

주의: 이 파일은 `./resend-provider`를 import하므로 Task 6에서 그 파일을 만들기 전까지는 `index.test.ts`가 import 에러가 난다. **이 스텝에서 `lib/email/resend-provider.ts`에 최소 스텁을 먼저 만든 뒤** Task 6에서 본구현으로 채운다:

`lib/email/resend-provider.ts` (임시 스텁):
```typescript
import type { EmailProvider, EmailSendInput, EmailSendResult } from "./types";

export class ResendProvider implements EmailProvider {
  constructor(_apiKey: string, _from: string) {}
  async send(_input: EmailSendInput): Promise<EmailSendResult> {
    return { status: "failed", reason: "not implemented" };
  }
}
```

Run: `npm test -- lib/email/index.test.ts` → PASS.

- [ ] **Step 6: 커밋**

```bash
git add lib/email/types.ts lib/email/mock-provider.ts lib/email/mock-provider.test.ts lib/email/index.ts lib/email/index.test.ts lib/email/resend-provider.ts
git commit -m "feat: add EmailProvider interface, mock provider, selector"
```

---

## Task 6: Resend 실발송 provider

**Files:**
- Modify: `lib/email/resend-provider.ts` (스텁 → 본구현)
- Test: `lib/email/resend-provider.test.ts`

**Interfaces:**
- Consumes: `Resend` from `resend`; `composeEmail` from `./compose`; `EmailProvider`, `EmailSendInput`, `EmailSendResult` from `./types`
- Produces: `class ResendProvider implements EmailProvider` — 인라인 이미지(content_id)와 원본 첨부를 붙여 Resend로 발송, 결과를 success/failed로 매핑.

- [ ] **Step 1: 실패하는 테스트 작성 (resend SDK 모킹)**

`lib/email/resend-provider.test.ts`:
```typescript
import { describe, it, expect, vi, beforeEach } from "vitest";

const sendMock = vi.fn();
vi.mock("resend", () => ({
  Resend: vi.fn().mockImplementation(() => ({ emails: { send: sendMock } })),
}));

import { ResendProvider } from "./resend-provider";
import type { EmailSendInput } from "./types";

const input: EmailSendInput = {
  to: "a@b.com",
  subject: "제목",
  message: "메모",
  pageImages: [Buffer.from("p1"), Buffer.from("p2")],
  attachment: { filename: "d.pdf", content: Buffer.from("orig"), contentType: "application/pdf" },
};

beforeEach(() => sendMock.mockReset());

describe("ResendProvider", () => {
  it("sends with inline images (content_id) + original attachment and returns success", async () => {
    sendMock.mockResolvedValueOnce({ data: { id: "e1" }, error: null });
    const r = await new ResendProvider("key", "fax@ifax.myazit.kr").send(input);
    expect(r.status).toBe("success");
    const arg = sendMock.mock.calls[0][0];
    expect(arg.from).toBe("fax@ifax.myazit.kr");
    expect(arg.to).toBe("a@b.com");
    expect(arg.subject).toBe("제목");
    // 2 inline + 1 original
    expect(arg.attachments).toHaveLength(3);
    expect(arg.attachments[0].content_id).toBe("page-1");
    expect(arg.attachments[1].content_id).toBe("page-2");
    expect(arg.attachments[2].content_id).toBeUndefined();
    expect(arg.attachments[2].filename).toBe("d.pdf");
  });

  it("returns failed when Resend responds with an error", async () => {
    sendMock.mockResolvedValueOnce({ data: null, error: { message: "bad address" } });
    const r = await new ResendProvider("key", "from@x.com").send(input);
    expect(r.status).toBe("failed");
    expect(r.reason).toContain("bad address");
  });

  it("returns failed when the SDK throws", async () => {
    sendMock.mockRejectedValueOnce(new Error("network"));
    const r = await new ResendProvider("key", "from@x.com").send(input);
    expect(r.status).toBe("failed");
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npm test -- lib/email/resend-provider.test.ts`
Expected: FAIL (스텁이 항상 failed/not implemented).

- [ ] **Step 3: 본구현으로 교체**

`lib/email/resend-provider.ts`:
```typescript
import { Resend } from "resend";
import { composeEmail } from "./compose";
import type { EmailProvider, EmailSendInput, EmailSendResult } from "./types";

export class ResendProvider implements EmailProvider {
  private client: Resend;
  private from: string;

  constructor(apiKey: string, from: string) {
    this.client = new Resend(apiKey);
    this.from = from;
  }

  async send(input: EmailSendInput): Promise<EmailSendResult> {
    const { html, inlineImages } = composeEmail(input.pageImages, input.message);
    const attachments = [
      ...inlineImages.map((im) => ({
        filename: im.filename,
        content: im.content,
        content_id: im.cid,
      })),
      {
        filename: input.attachment.filename,
        content: input.attachment.content,
      },
    ];

    try {
      const { error } = await this.client.emails.send({
        from: this.from,
        to: input.to,
        subject: input.subject,
        html,
        attachments,
      });
      if (error) return { status: "failed", reason: error.message };
      return { status: "success" };
    } catch (e) {
      return { status: "failed", reason: e instanceof Error ? e.message : "이메일 발송 실패" };
    }
  }
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `npm test -- lib/email/resend-provider.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: 커밋**

```bash
git add lib/email/resend-provider.ts lib/email/resend-provider.test.ts
git commit -m "feat: implement Resend email provider"
```

---

## Task 7: 통합 핸들러 + /api/send, /api/status 엔드포인트

**Files:**
- Create: `lib/delivery/read-document.ts`, `lib/delivery/handle-send.ts`, `app/api/send/route.ts`, `app/api/status/[id]/route.ts`
- Test: `lib/delivery/handle-send.test.ts`
- Delete: `lib/fax/handle-fax-post.ts`, `app/api/fax/route.ts`, `app/api/fax/route.test.ts`, `app/api/fax/[id]/route.ts`

**Interfaces:**
- Consumes: `validateFaxNumber`, `validateEmail`, `MAX_SUBJECT_LENGTH`, `MAX_MESSAGE_LENGTH`, `MAX_EMAIL_PAGES`, `MAX_EMAIL_ATTACHMENT_BYTES`, `MAX_TEXT_LENGTH` from `@/lib/validation`; `validateFile` from `@/lib/validation`; `textToPdf` from `@/lib/text-to-pdf`; `getFaxProvider` from `@/lib/fax`; `getEmailProvider` from `@/lib/email`; `toPageImages`, `PageLimitError` from `@/lib/render/page-images`; `createJob`, `getJob` from `@/lib/store`
- Produces:
  - `readDocument(form: FormData): Promise<{ ok: true; buf: Buffer; filename: string; contentType: string; kind: "pdf" | "image" } | { ok: false; status: number; error: string }>`
  - `handleSend(form: FormData): Promise<{ status: number; body: unknown }>`
  - `POST /api/send`, `GET /api/status/[id]`

- [ ] **Step 1: read-document 구현 (핸들러 테스트가 이걸 간접 검증)**

`lib/delivery/read-document.ts`:
```typescript
import { validateFile, MAX_TEXT_LENGTH } from "@/lib/validation";
import { textToPdf } from "@/lib/text-to-pdf";

export type DocKind = "pdf" | "image";
export type ReadDocResult =
  | { ok: true; buf: Buffer; filename: string; contentType: string; kind: DocKind }
  | { ok: false; status: number; error: string };

export async function readDocument(form: FormData): Promise<ReadDocResult> {
  const mode = String(form.get("mode") ?? "file");

  if (mode === "text") {
    const text = String(form.get("text") ?? "");
    if (text.trim().length === 0) return { ok: false, status: 400, error: "보낼 텍스트를 입력해주세요." };
    if (text.length > MAX_TEXT_LENGTH) {
      return { ok: false, status: 400, error: "텍스트가 너무 깁니다. 5만 자 이내로 입력해주세요." };
    }
    const buf = await textToPdf(text);
    return { ok: true, buf, filename: "document.pdf", contentType: "application/pdf", kind: "pdf" };
  }

  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, status: 400, error: "보낼 파일을 선택해주세요." };
  const fileCheck = validateFile({ type: file.type, size: file.size });
  if (!fileCheck.ok) return { ok: false, status: 400, error: fileCheck.error };
  const buf = Buffer.from(await file.arrayBuffer());
  const kind: DocKind = file.type === "application/pdf" ? "pdf" : "image";
  return { ok: true, buf, filename: file.name, contentType: file.type, kind };
}
```

- [ ] **Step 2: 실패하는 핸들러 테스트 작성**

`lib/delivery/handle-send.test.ts`:
```typescript
// @vitest-environment node
import { describe, it, expect } from "vitest";
import { handleSend } from "./handle-send";

function form(fields: Record<string, string>, file?: { name: string; type: string; bytes: Uint8Array }) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  if (file) fd.set("file", new File([file.bytes], file.name, { type: file.type }));
  return fd;
}

describe("handleSend — fax channel (regression)", () => {
  it("accepts text fax and returns jobId", async () => {
    const res = await handleSend(form({ channel: "fax", to: "02-1234-5678", mode: "text", text: "안녕" }));
    expect(res.status).toBe(201);
    expect((res.body as { jobId: string }).jobId).toBeTruthy();
  });
  it("rejects invalid fax number", async () => {
    const res = await handleSend(form({ channel: "fax", to: "abc", mode: "text", text: "hi" }));
    expect(res.status).toBe(400);
  });
});

describe("handleSend — email channel", () => {
  it("rejects invalid email", async () => {
    const res = await handleSend(form({ channel: "email", to: "nope", mode: "text", text: "hi" }));
    expect(res.status).toBe(400);
  });
  it("rejects empty text in email mode", async () => {
    const res = await handleSend(form({ channel: "email", to: "a@b.com", mode: "text", text: "" }));
    expect(res.status).toBe(400);
  });
  it("accepts email with text and returns jobId (mock provider)", async () => {
    const res = await handleSend(form({ channel: "email", to: "a@b.com", mode: "text", text: "안녕하세요 인라인" }));
    expect(res.status).toBe(201);
    expect((res.body as { jobId: string }).jobId).toBeTruthy();
  }, 30000);
  it("rejects an over-long subject", async () => {
    const res = await handleSend(form({ channel: "email", to: "a@b.com", mode: "text", text: "hi", subject: "x".repeat(201) }));
    expect(res.status).toBe(400);
  });
});

describe("handleSend — unknown channel", () => {
  it("rejects unknown channel", async () => {
    const res = await handleSend(form({ channel: "carrier-pigeon", to: "x", mode: "text", text: "hi" }));
    expect(res.status).toBe(400);
  });
});
```

- [ ] **Step 3: 테스트 실패 확인**

Run: `npm test -- lib/delivery/handle-send.test.ts`
Expected: FAIL (모듈 없음).

- [ ] **Step 4: handle-send 구현**

`lib/delivery/handle-send.ts`:
```typescript
import { randomUUID } from "node:crypto";
import {
  validateFaxNumber,
  validateEmail,
  MAX_SUBJECT_LENGTH,
  MAX_MESSAGE_LENGTH,
  MAX_EMAIL_PAGES,
  MAX_EMAIL_ATTACHMENT_BYTES,
} from "@/lib/validation";
import { getFaxProvider } from "@/lib/fax";
import { getEmailProvider } from "@/lib/email";
import { createJob } from "@/lib/store";
import { readDocument } from "./read-document";
import { toPageImages, PageLimitError } from "@/lib/render/page-images";

type HandlerResult = { status: number; body: unknown };

export async function handleSend(form: FormData): Promise<HandlerResult> {
  const channel = String(form.get("channel") ?? "fax");
  if (channel === "fax") return handleFax(form);
  if (channel === "email") return handleEmail(form);
  return { status: 400, body: { error: "알 수 없는 전송 채널입니다." } };
}

async function handleFax(form: FormData): Promise<HandlerResult> {
  const numberCheck = validateFaxNumber(String(form.get("to") ?? ""));
  if (!numberCheck.ok) return { status: 400, body: { error: numberCheck.error } };

  const doc = await readDocument(form);
  if (!doc.ok) return { status: doc.status, body: { error: doc.error } };

  const provider = getFaxProvider();
  const { jobId } = await provider.send({ to: numberCheck.value, file: doc.buf, filename: doc.filename });
  createJob({ jobId, channel: "fax", to: numberCheck.value, status: "sending", createdAt: Date.now() });
  return { status: 201, body: { jobId } };
}

async function handleEmail(form: FormData): Promise<HandlerResult> {
  const emailCheck = validateEmail(String(form.get("to") ?? ""));
  if (!emailCheck.ok) return { status: 400, body: { error: emailCheck.error } };

  const subjectRaw = String(form.get("subject") ?? "").trim();
  const message = String(form.get("message") ?? "").trim();
  if (subjectRaw.length > MAX_SUBJECT_LENGTH) return { status: 400, body: { error: "제목이 너무 깁니다." } };
  if (message.length > MAX_MESSAGE_LENGTH) return { status: 400, body: { error: "메시지가 너무 깁니다." } };
  const subject = subjectRaw.length > 0 ? subjectRaw : "문서가 도착했습니다";

  const doc = await readDocument(form);
  if (!doc.ok) return { status: doc.status, body: { error: doc.error } };
  if (doc.buf.length > MAX_EMAIL_ATTACHMENT_BYTES) {
    return { status: 400, body: { error: "첨부 용량이 너무 큽니다." } };
  }

  let pageImages: Buffer[];
  try {
    pageImages = await toPageImages({ kind: doc.kind, bytes: doc.buf }, MAX_EMAIL_PAGES);
  } catch (e) {
    if (e instanceof PageLimitError) {
      return { status: 400, body: { error: `문서가 너무 깁니다. 최대 ${MAX_EMAIL_PAGES}페이지까지 보낼 수 있습니다.` } };
    }
    throw e;
  }

  const provider = getEmailProvider();
  const result = await provider.send({
    to: emailCheck.value,
    subject,
    message: message.length > 0 ? message : undefined,
    pageImages,
    attachment: { filename: doc.filename, content: doc.buf, contentType: doc.contentType },
  });

  const jobId = `email-${randomUUID()}`;
  createJob({
    jobId,
    channel: "email",
    to: emailCheck.value,
    status: result.status,
    reason: result.reason,
    createdAt: Date.now(),
  });
  return { status: 201, body: { jobId } };
}
```

- [ ] **Step 5: 테스트 통과 확인**

Run: `npm test -- lib/delivery/handle-send.test.ts`
Expected: PASS (8 cases).

- [ ] **Step 6: 라우트 생성 + 기존 fax 라우트 제거**

`app/api/send/route.ts`:
```typescript
import { NextRequest, NextResponse } from "next/server";
import { handleSend } from "@/lib/delivery/handle-send";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData();
    const { status, body } = await handleSend(form);
    return NextResponse.json(body, { status });
  } catch (err) {
    console.error("send POST failed:", err);
    return NextResponse.json({ error: "전송 처리 중 오류가 발생했습니다." }, { status: 500 });
  }
}
```

`app/api/status/[id]/route.ts`:
```typescript
import { NextResponse } from "next/server";
import { getFaxProvider } from "@/lib/fax";
import { getJob } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const job = getJob(id);
  if (!job) {
    return NextResponse.json({ error: "존재하지 않는 전송입니다." }, { status: 404 });
  }
  if (job.channel === "fax") {
    const s = await getFaxProvider().getStatus(id);
    return NextResponse.json({ status: s.status, reason: s.reason });
  }
  return NextResponse.json({ status: job.status, reason: job.reason });
}
```

기존 파일 삭제:
```bash
git rm lib/fax/handle-fax-post.ts app/api/fax/route.ts app/api/fax/route.test.ts "app/api/fax/[id]/route.ts"
rmdir "app/api/fax/[id]" app/api/fax 2>/dev/null || true
```

- [ ] **Step 7: 전체 테스트 + 빌드**

Run: `npm test`
Expected: 전체 PASS (삭제된 route.test 대신 handle-send.test 포함).

Run: `npm run build`
Expected: 성공. 라우트 목록에 `/api/send`, `/api/status/[id]`가 보이고 `/api/fax`는 없어야 함.

- [ ] **Step 8: 커밋**

```bash
git add -A
git commit -m "feat: unified /api/send and /api/status with fax+email channels"
```

---

## Task 8: 프론트엔드 — 채널 토글 + 이메일 입력

**Files:**
- Create: `components/SendForm.tsx`, `components/SendForm.test.tsx`
- Modify: `app/page.tsx`
- Delete: `components/FaxForm.tsx`, `components/FaxForm.test.tsx`

**Interfaces:**
- Consumes: `POST /api/send`, `GET /api/status/:id`; `FileDropzone`, `StatusPanel`
- Produces: `SendForm` 클라이언트 컴포넌트.

- [ ] **Step 1: SendForm 실패 테스트 작성**

`components/SendForm.test.tsx`:
```tsx
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SendForm } from "./SendForm";

beforeEach(() => { vi.restoreAllMocks(); });
afterEach(() => { vi.restoreAllMocks(); });

describe("SendForm", () => {
  it("switches recipient field when email channel is selected", () => {
    render(<SendForm />);
    expect(screen.getByPlaceholderText("받는 팩스번호")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "이메일" }));
    expect(screen.getByPlaceholderText("받는 이메일")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("제목 (선택)")).toBeInTheDocument();
  });

  it("shows a validation error for an invalid email", async () => {
    render(<SendForm />);
    fireEvent.click(screen.getByRole("button", { name: "이메일" }));
    fireEvent.click(screen.getByText("텍스트"));
    fireEvent.change(screen.getByPlaceholderText("받는 이메일"), { target: { value: "nope" } });
    fireEvent.change(screen.getByPlaceholderText("보낼 내용을 입력하세요"), { target: { value: "hi" } });
    fireEvent.click(screen.getByRole("button", { name: "보내기" }));
    await waitFor(() => expect(screen.getByText(/이메일/)).toBeInTheDocument());
  });

  it("submits email and polls status to success", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ jobId: "e1" }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ status: "success" }) });
    vi.stubGlobal("fetch", fetchMock);

    render(<SendForm />);
    fireEvent.click(screen.getByRole("button", { name: "이메일" }));
    fireEvent.click(screen.getByText("텍스트"));
    fireEvent.change(screen.getByPlaceholderText("받는 이메일"), { target: { value: "a@b.com" } });
    fireEvent.change(screen.getByPlaceholderText("보낼 내용을 입력하세요"), { target: { value: "안녕" } });
    fireEvent.click(screen.getByRole("button", { name: "보내기" }));

    await waitFor(() => expect(screen.getByText(/전송 성공/)).toBeInTheDocument(), { timeout: 3000 });
    expect(fetchMock).toHaveBeenCalledWith("/api/send", expect.objectContaining({ method: "POST" }));
  });
});
```

- [ ] **Step 2: 테스트 실패 확인**

Run: `npm test -- components/SendForm.test.tsx`
Expected: FAIL.

- [ ] **Step 3: SendForm 구현**

`components/SendForm.tsx`:
```tsx
"use client";
import { useEffect, useRef, useState } from "react";
import { FileDropzone } from "./FileDropzone";
import { StatusPanel } from "./StatusPanel";
import type { FaxStatus } from "@/lib/fax/types";

type Channel = "fax" | "email";
type Mode = "file" | "text";

const inputStyle = { width: "100%", padding: 10, marginTop: 12, borderRadius: 8, border: "1px solid #c9ced6" } as const;

export function SendForm() {
  const [channel, setChannel] = useState<Channel>("fax");
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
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
  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  function poll(jobId: string) {
    stopPolling();
    pollRef.current = setInterval(async () => {
      const res = await fetch(`/api/status/${jobId}`);
      if (!res.ok) return;
      const data: { status: FaxStatus; reason?: string } = await res.json();
      setStatus(data.status);
      setReason(data.reason);
      if (data.status === "success" || data.status === "failed") { stopPolling(); setSending(false); }
    }, 1500);
  }

  function validateRecipient(): string | null {
    if (channel === "fax") {
      if (to.replace(/\D/g, "").length < 8) return "올바른 팩스번호를 입력해주세요.";
    } else {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) return "올바른 이메일 주소를 입력해주세요.";
    }
    return null;
  }

  async function onSubmit() {
    setError(null);
    const recipientErr = validateRecipient();
    if (recipientErr) { setError(recipientErr); return; }
    if (mode === "file" && !file) { setError("보낼 파일을 선택해주세요."); return; }
    if (mode === "text" && text.trim().length === 0) { setError("보낼 텍스트를 입력해주세요."); return; }

    const fd = new FormData();
    fd.set("channel", channel);
    fd.set("to", to);
    fd.set("mode", mode);
    if (mode === "file" && file) fd.set("file", file);
    if (mode === "text") fd.set("text", text);
    if (channel === "email") { fd.set("subject", subject); fd.set("message", message); }

    setSending(true); setStatus("sending"); setReason(undefined);
    try {
      const res = await fetch("/api/send", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) { setError(data.error ?? "전송에 실패했습니다."); setSending(false); setStatus(null); return; }
      poll(data.jobId);
    } catch {
      setError("네트워크 오류가 발생했습니다."); setSending(false); setStatus(null);
    }
  }

  const tab = (active: boolean) => ({
    flex: 1, padding: 8, border: "none", borderRadius: 8,
    background: active ? "#2563eb" : "#e5e7eb", color: active ? "#fff" : "#000",
  }) as const;

  return (
    <div style={{ maxWidth: 480, margin: "40px auto", padding: 24 }}>
      <h1 style={{ fontSize: 22 }}>📠 문서 보내기</h1>

      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        <button type="button" onClick={() => setChannel("fax")} aria-pressed={channel === "fax"} style={tab(channel === "fax")}>팩스</button>
        <button type="button" onClick={() => setChannel("email")} aria-pressed={channel === "email"} style={tab(channel === "email")}>이메일</button>
      </div>

      {channel === "fax" ? (
        <input placeholder="받는 팩스번호" value={to} onChange={(e) => setTo(e.target.value)} style={inputStyle} />
      ) : (
        <>
          <input placeholder="받는 이메일" value={to} onChange={(e) => setTo(e.target.value)} style={inputStyle} />
          <input placeholder="제목 (선택)" value={subject} onChange={(e) => setSubject(e.target.value)} style={inputStyle} />
          <input placeholder="메시지 (선택)" value={message} onChange={(e) => setMessage(e.target.value)} style={inputStyle} />
        </>
      )}

      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <button type="button" onClick={() => setMode("file")} aria-pressed={mode === "file"} style={tab(mode === "file")}>파일</button>
        <button type="button" onClick={() => setMode("text")} aria-pressed={mode === "text"} style={tab(mode === "text")}>텍스트</button>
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
        {sending ? "전송 중..." : "보내기"}
      </button>

      <StatusPanel status={status} reason={reason} />
    </div>
  );
}
```

- [ ] **Step 4: page.tsx 교체 + 기존 FaxForm 삭제**

`app/page.tsx`:
```tsx
import { SendForm } from "@/components/SendForm";

export default function Home() {
  return (
    <main>
      <SendForm />
    </main>
  );
}
```

삭제:
```bash
git rm components/FaxForm.tsx components/FaxForm.test.tsx
```

- [ ] **Step 5: 테스트 통과 확인 + 빌드**

Run: `npm test -- components/SendForm.test.tsx`
Expected: PASS (3 cases).

Run: `npm test`
Expected: 전체 PASS.

Run: `npm run build`
Expected: 성공.

- [ ] **Step 6: 커밋**

```bash
git add -A
git commit -m "feat: SendForm UI with fax/email channel toggle"
```

---

## Task 9: Docker 이미지 + 배포 환경변수 + 컨테이너 스모크

**Files:**
- Modify: `Dockerfile`, `docker-compose.yml`, `.env.example`

**Interfaces:**
- Consumes: 전체
- Produces: 이메일 채널까지 동작하는 프로덕션 이미지 + 환경변수 배선.

- [ ] **Step 1: Dockerfile — native 모듈 런타임 보강**

`Dockerfile`의 실행 단계에서 standalone은 node_modules를 최소만 포함하므로, native 모듈(@napi-rs/canvas)과 pdf-to-img/pdfjs가 런타임에 확실히 존재하도록 한다. 빌드 단계의 `node_modules`를 실행 이미지에 복사하는 방식으로 교체한다(standalone + 전체 node_modules 병행).

실행 단계(`FROM node:22-alpine AS run` 이후)를 다음으로 교체:
```dockerfile
FROM node:22-alpine AS run
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=5001
ENV HOSTNAME=0.0.0.0

# standalone 서버 + 정적 자산
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/assets ./assets
# native 모듈(@napi-rs/canvas)과 pdf-to-img/pdfjs 런타임 보장:
# standalone 트레이싱이 native .node 바이너리를 놓칠 수 있어 명시적으로 덮어쓴다.
COPY --from=build /app/node_modules/@napi-rs ./node_modules/@napi-rs
COPY --from=build /app/node_modules/pdf-to-img ./node_modules/pdf-to-img
COPY --from=build /app/node_modules/pdfjs-dist ./node_modules/pdfjs-dist

EXPOSE 5001
CMD ["node", "server.js"]
```

Task 3 Step 5에서 alpine용으로 추가 apk 패키지가 필요했다면, 빌드/실행 단계 상단에 `RUN apk add --no-cache <패키지>`를 추가한다(리포트 참고).

- [ ] **Step 2: docker-compose 환경변수 배선**

`docker-compose.yml`의 `environment:`에 이메일 변수 추가(기존 FAX_PROVIDER 아래):
```yaml
    environment:
      - FAX_PROVIDER=${FAX_PROVIDER:-mock}
      - EMAIL_PROVIDER=${EMAIL_PROVIDER:-mock}
      - RESEND_API_KEY=${RESEND_API_KEY:-}
      - EMAIL_FROM=${EMAIL_FROM:-}
```

- [ ] **Step 3: .env.example 갱신**

`.env.example`:
```
# 팩스 전송 업체 (미설정 시 mock)
FAX_PROVIDER=mock

# 이메일 전송 (미설정 시 mock). 실발송은 resend + 아래 값 필요.
EMAIL_PROVIDER=mock
# RESEND_API_KEY=re_xxx
# EMAIL_FROM=fax@ifax.myazit.kr
```

- [ ] **Step 4: 이미지 빌드**

Run: `docker build -t ifax-frontend:emailtest .`
Expected: 빌드 성공.

- [ ] **Step 5: 컨테이너 스모크 (팩스 회귀 + 이메일 mock + 래스터화)**

Run:
```bash
docker rm -f ifax-et >/dev/null 2>&1
docker run -d --name ifax-et -p 127.0.0.1:5098:5001 ifax-frontend:emailtest
sleep 4
# healthz
curl -s http://localhost:5098/healthz; echo
# fax (회귀)
curl -s -X POST http://localhost:5098/api/send -F channel=fax -F to=02-1234-5678 -F mode=text -F text=회귀; echo
# email + PDF 래스터화 (텍스트→PDF→PNG→mock 발송): 즉시 success 상태여야 함
R=$(curl -s -X POST http://localhost:5098/api/send -F channel=email -F to=a@b.com -F mode=text -F "text=컨테이너 이메일 인라인 렌더 테스트")
echo "$R"
J=$(echo "$R" | sed -n 's/.*"jobId":"\([^"]*\)".*/\1/p')
curl -s "http://localhost:5098/api/status/$J"; echo
docker logs ifax-et 2>&1 | grep -iE "error|canvas|cannot|ENOENT" | head || echo "(no errors)"
docker rm -f ifax-et >/dev/null 2>&1
```
Expected: healthz `ok`; fax POST → `{jobId}`; email POST → `{jobId}`; status → `{"status":"success"}`; 로그에 canvas/native 에러 없음.
만약 email status가 failed거나 로그에 canvas 오류가 있으면, Step 1의 native 모듈 복사/apk 패키지를 조정하고 재빌드 후 재검증(상태 BLOCKED로 올리지 말고 이 태스크 안에서 해결 시도).

- [ ] **Step 6: 커밋**

```bash
git add Dockerfile docker-compose.yml .env.example
git commit -m "chore: bundle native canvas deps in image, wire email env vars"
```

---

## Task 10: 문서 갱신

**Files:**
- Modify: `README.md`

**Interfaces:**
- Consumes: 전체
- Produces: 이메일 채널 사용법 + 환경변수 + Resend/DNS 안내.

- [ ] **Step 1: 전체 게이트 재확인**

Run: `npm test`
Expected: 전체 PASS.

Run: `npm run build`
Expected: 성공.

- [ ] **Step 2: README 갱신**

`README.md`를 아래로 교체:
```markdown
# iFax — 문서 보내기 (팩스 / 이메일)

파일(PDF/이미지) 또는 텍스트를 **팩스** 또는 **이메일**로 보낸다.
이메일은 문서 페이지를 이미지로 렌더해 본문에 인라인으로 보여주고(팩스처럼) 원본을 첨부한다.
기본은 실제 전송 없이 동작하는 mock 모드.

## 실행
\`\`\`bash
npm install
npm run dev   # http://localhost:3000
\`\`\`

## 테스트
\`\`\`bash
npm test
\`\`\`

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
\`\`\`
```
(README 코드펜스의 `\`\`\``는 실제 파일에선 진짜 삼중 백틱으로 작성.)

- [ ] **Step 3: 커밋**

```bash
git add README.md
git commit -m "docs: document email channel and Resend setup"
```

---

## Self-Review 결과

- **Spec 커버리지:** 채널 모델/아키텍처 → Task 2·5·6·7. 화면/흐름 → Task 8. 데이터 흐름·래스터화 → Task 3·7. compose(CID) → Task 4. EmailProvider(mock/resend/index) → Task 5·6. 상태 일원화(channel별 GET) → Task 7. 상한·검증 → Task 1·7. 배포/env/native 검증 → Task 3(조기)·9. 문서 → Task 10. 누락 없음.
- **플레이스홀더:** 모든 코드/명령/기대출력 구체화. TODO/TBD 없음. (Task 5의 resend 스텁은 Task 6에서 본구현으로 대체됨을 명시.)
- **타입 일관성:** `Channel`, `DeliveryJob`, `EmailProvider.send`, `EmailSendInput/Result`, `EmailAttachment`, `composeEmail`, `InlineImage`, `toPageImages/PageLimitError/PageImageInput`, `readDocument`, `handleSend`, `getEmailProvider`, `validateEmail` 시그니처가 정의 태스크와 소비 태스크에서 일치. 저장소 `createJob(DeliveryJob)`에 channel 필수 → 모든 호출부(fax/email) 반영.
- **리스크:** native 모듈(pdf-to-img/@napi-rs/canvas)의 alpine 동작은 Task 3에서 조기 검증하고 Task 9에서 이미지에 번들. pdf-to-img API(`pdf(bytes,{scale}).length` + async iterator)는 테스트가 실측으로 검증.
