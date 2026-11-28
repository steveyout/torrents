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
      absolute: `Audiobook & Audio Torrents - Unabridged Audiobooks | ${domainConfig.brand}`,
    },
    description: `Download verified unabridged audiobooks, podcasts, and sound recordings on ${domainConfig.brand}.`,
    alternates: {
      canonical: `${domainConfig.baseUrl}/audio`,
    },
    openGraph: {
      title: `Audiobook Torrents - ${domainConfig.brand}`,
      description: `Download unabridged audiobooks on ${domainConfig.brand}.`,
      url: `${domainConfig.baseUrl}/audio`,
      siteName: domainConfig.brand,
    },
  };
}

export default function Layout({ children }) {
  return <MainLayout>{children}</MainLayout>;
}
