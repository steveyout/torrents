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
    title: {
      absolute: `Game Torrents - Discover & Download PC & Indie Games | ${domainConfig.brand}`,
    },
    description: `Discover top-rated PC and indie games via IGDB and search verified game torrents with fast seeds on ${domainConfig.brand}.`,
    alternates: {
      canonical: `${domainConfig.baseUrl}/games`,
    },
    openGraph: {
      title: `Game Torrents - ${domainConfig.brand}`,
      description: `Discover top-rated PC and indie games on ${domainConfig.brand}.`,
      url: `${domainConfig.baseUrl}/games`,
      siteName: domainConfig.brand,
    },
  };
}

export default function Layout({ children }) {
  return <MainLayout>{children}</MainLayout>;
}
