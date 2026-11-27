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
    title: `Book & eBook Torrents - EPUB, PDF, Comics & Manga | ${domainConfig.brand}`,
    description: `Download verified eBooks in EPUB and PDF format, magazines, and comics on ${domainConfig.brand} (${domainConfig.domain}).`,
    alternates: {
      canonical: `${domainConfig.baseUrl}/books`,
    },
    openGraph: {
      title: `Book Torrents - ${domainConfig.brand}`,
      description: `Download verified eBooks on ${domainConfig.brand}.`,
      url: `${domainConfig.baseUrl}/books`,
      siteName: domainConfig.brand,
    },
  };
}

export default function Layout({ children }) {
  return <MainLayout>{children}</MainLayout>;
}
