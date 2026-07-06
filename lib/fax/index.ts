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
