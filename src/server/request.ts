import 'server-only';

/**
 * Client IP for audit and lockout. Assumes the app runs behind the bank's reverse proxy, which sets
 * X-Forwarded-For. Without a proxy the header can be forged, so lockout is also applied per username.
 */
export function clientIp(headers: Headers): string | null {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const ip = forwarded || headers.get('x-real-ip')?.trim() || null;
  return ip ? ip.slice(0, 45) : null;
}

export const userAgent = (headers: Headers): string | null => headers.get('user-agent')?.slice(0, 400) ?? null;
