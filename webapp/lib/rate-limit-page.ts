import { NextResponse, type NextRequest } from "next/server";

const RETRY_SECONDS = 30;

const COPY = {
  ar: { title: "لحظة من فضلك", body: "وصلت طلبات كثيرة في وقت قصير. ستُعاد محاولة فتح الصفحة تلقائيًا خلال ثوانٍ.", retry: "إعادة المحاولة الآن" },
  en: { title: "One moment, please", body: "Too many requests arrived in a short time. The page will try again by itself in a few seconds.", retry: "Try again now" },
} as const;

/**
 * The proxy's 429 (teacher audit T-029, 2026-12-10). A person opening a page gets a short page in
 * their language that retries by itself, instead of raw JSON; API callers keep the coded error.
 * The limit itself is unchanged.
 */
export function rateLimitedResponse(req: NextRequest): NextResponse {
  const wantsPage = (req.headers.get("accept") ?? "").includes("text/html") && !req.nextUrl.pathname.startsWith("/api/");
  if (!wantsPage) {
    return NextResponse.json(
      { error: { code: "RATE_LIMITED", message: "Too many requests. Try again later." } },
      { status: 429, headers: { "Retry-After": String(RETRY_SECONDS) } },
    );
  }
  const locale = req.nextUrl.pathname.startsWith("/en") ? "en" : "ar";
  const copy = COPY[locale];
  const html = `<!doctype html><html lang="${locale}" dir="${locale === "ar" ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="${RETRY_SECONDS}"><title>${copy.title}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f7f9fc;color:#1b365d;font-family:Tajawal,Cairo,"Segoe UI",system-ui,sans-serif}main{max-width:28rem;padding:2rem 1.5rem;text-align:center}h1{font-size:1.5rem;margin:0 0 .75rem}p{color:#44474e;line-height:1.7;margin:0 0 1.5rem}a{display:inline-block;min-height:44px;line-height:44px;padding:0 1.25rem;border-radius:.5rem;background:#00897b;color:#fff;font-weight:700;text-decoration:none}@media (prefers-color-scheme:dark){body{background:#0f1620;color:#e6ebf2}p{color:#aab4c2}}</style></head><body><main><h1>${copy.title}</h1><p>${copy.body}</p><a href="">${copy.retry}</a></main></body></html>`;
  return new NextResponse(html, { status: 429, headers: { "content-type": "text/html; charset=utf-8", "Retry-After": String(RETRY_SECONDS) } });
}
