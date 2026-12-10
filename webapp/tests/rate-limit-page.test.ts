/**
 * Throttled page loads (teacher audit T-029, 2026-12-10): a person opening a page gets a short,
 * localized "one moment" page that retries by itself; API callers keep the JSON error code.
 */
import { NextRequest } from "next/server";

import { rateLimitedResponse } from "../lib/rate-limit-page";

const request = (path: string, accept: string) => new NextRequest(`http://localhost${path}`, { headers: { accept } });

describe("rateLimitedResponse", () => {
  test("a page navigation gets a localized HTML page that retries", async () => {
    const response = rateLimitedResponse(request("/ar/teacher", "text/html,application/xhtml+xml"));
    expect(response.status).toBe(429);
    expect(response.headers.get("content-type")).toContain("text/html");
    expect(response.headers.get("retry-after")).toBe("30");
    const html = await response.text();
    expect(html).toContain('lang="ar"');
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("لحظة من فضلك");
    expect(html).toContain('http-equiv="refresh"');
  });

  test("English paths get the English page", async () => {
    const html = await rateLimitedResponse(request("/en/teacher/sessions", "text/html")).text();
    expect(html).toContain('lang="en"');
    expect(html).toContain("One moment, please");
  });

  test("API and data requests keep the JSON error", async () => {
    const response = rateLimitedResponse(request("/api/sessions", "application/json"));
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: { code: "RATE_LIMITED", message: "Too many requests. Try again later." } });
  });
});
