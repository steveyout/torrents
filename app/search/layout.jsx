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
      absolute: `Search Torrents & Magnet Links - ${domainConfig.brand}`,
    },
    description: `Search across verified torrent indexers on ${domainConfig.brand}. Instant magnet links, healthy seeders, 4K/1080p movies, TV series, PC games, and FLAC music.`,
    robots: {
      index: false,
      follow: false,
      googleBot: {
        index: false,
        follow: false,
      },
    },
  };
}

export default function Layout({ children }) {
  return <MainLayout>{children}</MainLayout>;
}
