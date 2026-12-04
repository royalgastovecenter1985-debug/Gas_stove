import 'server-only';
import { headers } from 'next/headers';

/** Best-effort client IP (behind a proxy, the first X-Forwarded-For entry). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get('x-forwarded-for')?.split(',')[0]?.trim();
  return (fwd || h.get('x-real-ip') || '0.0.0.0').slice(0, 45);
}

export async function userAgent(): Promise<string> {
  return ((await headers()).get('user-agent') || '').slice(0, 255);
}

