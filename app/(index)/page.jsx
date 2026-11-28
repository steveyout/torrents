import { headers } from 'next/headers';
import { CONFIG } from '@/config-global';
import { getDomainConfig } from '@/config/domains';
import { PostListHomeView } from '@/sections/movies/view';
import { getMovies, getTvShows, getTrending } from '@/actions/api';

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
      absolute: domainConfig.titleDefault,
    },
    description: domainConfig.description,
    keywords: domainConfig.keywords,
    alternates: {
      canonical: domainConfig.baseUrl,
    },
    openGraph: {
      title: domainConfig.titleDefault,
      description: domainConfig.description,
      url: domainConfig.baseUrl,
      siteName: domainConfig.brand,
      type: 'website',
    },
  };
}

export default async function Page() {
  // Fetch multiple categories in parallel for speed
  const [
    trendingData,
    popularMoviesData,
    topRatedTvData,
    upcomingMoviesData,
  ] = await Promise.all([
    getTrending('all', 'day'),
    getMovies('popular'),
    getTvShows('top_rated'),
    getMovies('upcoming'),
  ]);

  // Clean data results
  const data = {
    trending: trendingData?.results || [],
    popularMovies: popularMoviesData?.results || [],
    topRatedTv: topRatedTvData?.results || [],
    upcoming: upcomingMoviesData?.results || [],
  };

  return <PostListHomeView categories={data} />;
}
