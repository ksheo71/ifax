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
