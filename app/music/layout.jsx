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
      absolute: `Music Torrents - Lossless FLAC & 320kbps MP3 Albums | ${domainConfig.brand}`,
    },
    description: `Download verified high quality lossless FLAC and MP3 music torrents, albums, and discographies on ${domainConfig.brand}.`,
    alternates: {
      canonical: `${domainConfig.baseUrl}/music`,
    },
    openGraph: {
      title: `Music Torrents - ${domainConfig.brand}`,
      description: `Download lossless FLAC music on ${domainConfig.brand}.`,
      url: `${domainConfig.baseUrl}/music`,
      siteName: domainConfig.brand,
    },
  };
}

export default function Layout({ children }) {
  return <MainLayout>{children}</MainLayout>;
}
