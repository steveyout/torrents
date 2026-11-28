import { headers } from 'next/headers';
import { getDomainConfig } from '@/config/domains';
import { MainLayout } from '@/layouts/main';

// ----------------------------------------------------------------------

export async function generateMetadata() {
  let host = '';
  try {
    const headersList = await headers();
    host = headersList.get('x-forwarded-host') || headersList.get('host') || '';
  } catch {
    host = '';
  }
  const domainConfig = getDomainConfig(host);

  return {
    title: {
      absolute: `Browse All Torrents - Fast Seeds & Verified Magnets | ${domainConfig.brand}`,
    },
    description: `Browse verified BitTorrent releases across Movies, TV Series, Games, Software, and Music on ${domainConfig.brand}.`,
    keywords: `browse torrents, verified torrents, ${domainConfig.brand}, magnet links, 4k movies, games, flac music`,
    alternates: {
      canonical: `${domainConfig.baseUrl}/torrents`,
    },
    openGraph: {
      title: `Browse All Torrents | ${domainConfig.brand}`,
      description: `Browse verified BitTorrent releases on ${domainConfig.brand}.`,
      url: `${domainConfig.baseUrl}/torrents`,
      siteName: domainConfig.brand,
      type: 'website',
    },
  };
}

export default function Layout({ children }) {
  return <MainLayout>{children}</MainLayout>;
}
