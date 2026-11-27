import { headers } from 'next/headers';
import { getDomainConfig } from '@/config/domains';
import { MainLayout } from '@/layouts/main';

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
    title: `Game Torrents - Download PC, Repack & Console Games | ${domainConfig.brand}`,
    description: `Download verified PC games, FitGirl/DODI repacks, and console game torrents with fast seeds on ${domainConfig.brand} (${domainConfig.domain}).`,
    alternates: {
      canonical: `${domainConfig.baseUrl}/games`,
    },
    openGraph: {
      title: `Game Torrents - ${domainConfig.brand}`,
      description: `Download verified PC games and repacks on ${domainConfig.brand}.`,
      url: `${domainConfig.baseUrl}/games`,
      siteName: domainConfig.brand,
    },
  };
}

export default function Layout({ children }) {
  return <MainLayout>{children}</MainLayout>;
}
