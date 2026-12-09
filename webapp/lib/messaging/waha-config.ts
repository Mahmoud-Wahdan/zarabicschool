/**
 * WAHA connection settings (Batch 6). WAHA_URL is the base URL WITHOUT /api: the
 * Railway private address on the worker, the public HTTPS domain on Vercel.
 * Returns null unless all three are set — callers then hold jobs instead of failing them.
 */
export type WahaConfig = { baseUrl: string; apiKey: string; session: string };

export function getWahaConfig(env: Record<string, string | undefined> = process.env): WahaConfig | null {
  const raw = env.WAHA_URL?.trim();
  const apiKey = env.WAHA_API_KEY?.trim();
  const session = env.WAHA_SESSION?.trim();
  if (!raw || !apiKey || !session) return null;
  try {
    const url = new URL(raw.includes("://") ? raw : "https://" + raw);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) return null;
    return { baseUrl: url.href.replace(/\/+$/, ""), apiKey, session };
  } catch {
    return null;
  }
}
