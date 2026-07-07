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
