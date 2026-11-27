import { headers } from 'next/headers';
import { getDomainConfig } from '@/config/domains';
import { getMovies } from '@/actions/api';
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
    title: `Movie Torrents - Download 4K & 1080p Movies | ${domainConfig.brand}`,
    description: `Find and download the latest verified movie torrents, top-rated cinema releases, and 4K/1080p BluRay magnet links on ${domainConfig.brand} (${domainConfig.domain}).`,
    keywords: `movie torrents, download movies, 4k movies, 1080p bluray torrents, ${domainConfig.brand}, magnet links`,
    alternates: {
      canonical: `${domainConfig.baseUrl}/movies`,
    },
    openGraph: {
      title: `Explore Movie Torrents - ${domainConfig.brand}`,
      description: `Browse verified movie torrents and magnet links on ${domainConfig.brand}.`,
      url: `${domainConfig.baseUrl}/movies`,
      siteName: domainConfig.brand,
      type: 'website',
    },
  };
}

export default async function Page() {
  // Fetch movie-specific categories in parallel
  const [
    popularData,
    topRatedData,
    upcomingData,
    nowPlayingData,
  ] = await Promise.all([
    getMovies('popular'),
    getMovies('top_rated'),
    getMovies('upcoming'),
    getMovies('now_playing'),
  ]);

  // Organizing data specifically for Movie views
  const data = {
    popular: popularData?.results || [],
    topRated: topRatedData?.results || [],
    upcoming: upcomingData?.results || [],
    nowPlaying: nowPlayingData?.results || [],
  };

  return <PostListHomeView categories={data} />;
}
