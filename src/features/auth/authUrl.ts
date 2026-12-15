/** Parses Supabase auth redirect URLs (implicit `#access_token=…` or PKCE `?code=…`). */
export type ParsedAuthUrl = { accessToken?: string; refreshToken?: string; code?: string; type?: string; error?: string };

export function parseAuthUrl(url: string | null | undefined): ParsedAuthUrl {
  if (!url) return {};
  const out: ParsedAuthUrl = {};
  const parts = [url.split('#')[1], url.split('?')[1]?.split('#')[0]].filter(Boolean) as string[];
  for (const part of parts) {
    const q = new URLSearchParams(part);
    out.accessToken ??= q.get('access_token') ?? undefined;
    out.refreshToken ??= q.get('refresh_token') ?? undefined;
    out.code ??= q.get('code') ?? undefined;
    out.type ??= q.get('type') ?? undefined;
    out.error ??= q.get('error_description') ?? q.get('error') ?? undefined;
  }
  return out;
}
