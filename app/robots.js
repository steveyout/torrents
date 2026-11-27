import { headers } from 'next/headers';
import { CONFIG } from '@/config-global';
import { getDomainConfig } from '@/config/domains';

// ----------------------------------------------------------------------

export default async function robots() {
  let host = '';
  try {
    const headersList = await headers();
    host = headersList.get('x-forwarded-host') || headersList.get('host') || '';
  } catch {
    host = '';
  }
  const domainConfig = getDomainConfig(host);
  const baseUrl = (domainConfig.baseUrl || CONFIG.site.serverUrl || 'https://youplex.cc').replace(/\/+$/, '');

  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/admin/',
          '/_next/',
          '/search',
          '/search/*',
          '/watch/*',
          '/tv-ui/*',
          '/*?*sn=*',
          '/*?*ep=*',
          '/*?*season=*',
          '/*?*episode=*',
          '/*?*sort=*',
          '/*?*order=*',
          '/*?*indexers=*',
          '/*?*filter=*',
        ],
      },
      {
        userAgent: ['Googlebot', 'bingbot', 'YandexBot'],
        allow: '/',
        disallow: [
          '/api/',
          '/admin/',
          '/_next/',
          '/search',
          '/search/*',
          '/watch/*',
          '/tv-ui/*',
          '/*?*sn=*',
          '/*?*ep=*',
          '/*?*sort=*',
          '/*?*order=*',
          '/*?*indexers=*',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
