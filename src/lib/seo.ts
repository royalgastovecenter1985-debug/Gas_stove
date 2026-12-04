import 'server-only';
import type { Metadata } from 'next';
import { getSettings } from './settings';

/** The one public address of the site. Google must only ever see this host. */
export const PRODUCTION_ORIGIN = 'https://www.royalgasstovecenter.com';

/**
 * Origin used for canonical links, Open Graph, JSON-LD, robots.txt and the sitemap.
 * APP_URL overrides it (local development, self-hosting), except that a *.vercel.app address is
 * never used: it is a deployment alias, and advertising it made Google index gas-stove.vercel.app.
 */
export const SITE_ORIGIN = (() => {
  try {
    const url = new URL((process.env.APP_URL || '').trim());
    if (!url.hostname.endsWith('.vercel.app')) return url.origin;
  } catch {
    // APP_URL unset or invalid: fall through.
  }
  return process.env.NODE_ENV === 'production' ? PRODUCTION_ORIGIN : 'http://localhost:3000';
})();

/** Absolute URL on the canonical origin. Absolute URLs (e.g. Blob uploads) are returned unchanged. */
export function siteUrl(path = ''): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${SITE_ORIGIN}/${path.replace(/^\/+/, '')}`;
}

/**
 * Canonical link plus complete Open Graph tags for an indexable page. Pages need the full set
 * because a page's `openGraph` replaces the layout's (metadata is merged shallowly).
 */
export async function pageSeo(path: string, images?: string[]): Promise<Pick<Metadata, 'alternates' | 'openGraph'>> {
  const s = await getSettings();
  const url = siteUrl(path);
  return {
    alternates: { canonical: url },
    openGraph: {
      url,
      siteName: s.site_name || 'Royal Gas Stove Center',
      type: 'website',
      locale: 'en_IN',
      images: (images?.length ? images : ['/assets/img/og-image.jpg']).map(siteUrl),
    },
  };
}
