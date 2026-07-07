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
