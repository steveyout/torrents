import { headers } from 'next/headers';
import { getDomainConfig } from '@/config/domains';
import { getTvShows } from '@/actions/api';
import { PostListHomeView } from '@/sections/movies/view';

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
    title: `TV Series Torrents - Download Full Seasons & Episodes | ${domainConfig.brand}`,
    description: `Download verified TV show torrents, season packs, and latest HD episodes with fast seeds on ${domainConfig.brand} (${domainConfig.domain}).`,
    keywords: `tv show torrents, season pack torrents, tv series download, magnet links, ${domainConfig.brand}`,
    alternates: {
      canonical: `${domainConfig.baseUrl}/tv`,
    },
    openGraph: {
      title: `Explore TV Show Torrents - ${domainConfig.brand}`,
      description: `Browse verified TV series torrents and magnet links on ${domainConfig.brand}.`,
      url: `${domainConfig.baseUrl}/tv`,
      siteName: domainConfig.brand,
      type: 'website',
    },
  };
}

export default async function Page() {
  // Fetch TV-specific categories in parallel
  const [
    popularData,
    topRatedData,
    onTheAirData,
    airingTodayData,
  ] = await Promise.all([
    getTvShows('popular'),
    getTvShows('top_rated'),
    getTvShows('on_the_air'),
    getTvShows('airing_today'),
  ]);

  const data = {
    airingToday: airingTodayData?.results || [],
    onTheAir: onTheAirData?.results || [],
    popular: popularData?.results || [],
    topRated: topRatedData?.results || [],
  };

  return <PostListHomeView categories={data} />;
}
