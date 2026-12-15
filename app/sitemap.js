import { headers } from 'next/headers';
import { CONFIG } from '@/config-global';
import { getDomainConfig } from '@/config/domains';
import BLOCKED_URLS from '@/config/dmca-blocked.json';
import { getMovies, getTvShows, getTrending } from '@/actions/api';

// ----------------------------------------------------------------------

const BLOCKED_ID_SET = new Set(BLOCKED_URLS.filter((b) => b.id).map((b) => String(b.id)));
const BLOCKED_PATH_SET = new Set(
  BLOCKED_URLS.filter((b) => b.pathname).map((b) =>
    b.pathname.replace(/\/+$/, '').replace(/^\/watch/, '/torrent').toLowerCase()
  )
);

function isBlockedMedia(id, type, slug) {
  if (id && BLOCKED_ID_SET.has(String(id))) return true;
  const path = `/torrent/${type}/${slug}`.toLowerCase();
  return BLOCKED_PATH_SET.has(path);
}

function toSlug(name) {
  return encodeURIComponent(
    String(name || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
  );
}

export default async function sitemap() {
  let host = '';
  try {
    const headersList = await headers();
    host = headersList.get('x-forwarded-host') || headersList.get('host') || '';
  } catch {
    host = '';
  }
  const domainConfig = getDomainConfig(host);
  const baseUrl = (domainConfig.baseUrl || CONFIG.site.serverUrl || 'https://youplex.cc').replace(/\/+$/, '');

  // 1. Core High-Priority Category Landing Pages
  const staticRoutes = [
    { path: '', priority: 1.0, changeFrequency: 'daily' },
    { path: '/movies', priority: 0.9, changeFrequency: 'daily' },
    { path: '/tv', priority: 0.9, changeFrequency: 'daily' },
    { path: '/torrents', priority: 0.9, changeFrequency: 'daily' },
    { path: '/games', priority: 0.8, changeFrequency: 'daily' },
    { path: '/music', priority: 0.8, changeFrequency: 'daily' },
    { path: '/books', priority: 0.8, changeFrequency: 'daily' },
    { path: '/audio', priority: 0.8, changeFrequency: 'daily' },
  ].map((item) => ({
    url: `${baseUrl}${item.path}`,
    lastModified: new Date().toISOString(),
    changeFrequency: item.changeFrequency,
    priority: item.priority,
  }));

  // 2. Fetch pages 1-3 of Popular & Top Rated Movies/TV + Trending in parallel
  const [
    popMovies1,
    popMovies2,
    popMovies3,
    topMovies1,
    topMovies2,
    topMovies3,
    popTv1,
    popTv2,
    popTv3,
    topTv1,
    topTv2,
    topTv3,
    trendingRes,
  ] = await Promise.all([
    getMovies('popular', 1).catch(() => ({ results: [] })),
    getMovies('popular', 2).catch(() => ({ results: [] })),
    getMovies('popular', 3).catch(() => ({ results: [] })),
    getMovies('top_rated', 1).catch(() => ({ results: [] })),
    getMovies('top_rated', 2).catch(() => ({ results: [] })),
    getMovies('top_rated', 3).catch(() => ({ results: [] })),
    getTvShows('popular', 1).catch(() => ({ results: [] })),
    getTvShows('popular', 2).catch(() => ({ results: [] })),
    getTvShows('popular', 3).catch(() => ({ results: [] })),
    getTvShows('top_rated', 1).catch(() => ({ results: [] })),
    getTvShows('top_rated', 2).catch(() => ({ results: [] })),
    getTvShows('top_rated', 3).catch(() => ({ results: [] })),
    getTrending('all', 'week').catch(() => ({ results: [] })),
  ]);

  const trendingItems = trendingRes?.results || [];
  const trendingMovies = trendingItems.filter((item) => item.media_type === 'movie');
  const trendingTv = trendingItems.filter((item) => item.media_type === 'tv');

  const allMovies = [
    ...trendingMovies,
    ...(popMovies1?.results || []),
    ...(popMovies2?.results || []),
    ...(popMovies3?.results || []),
    ...(topMovies1?.results || []),
    ...(topMovies2?.results || []),
    ...(topMovies3?.results || []),
  ];

  const seenMovieIds = new Set();
  const movieRoutes = [];
  for (const movie of allMovies) {
    if (!movie?.id || !movie?.title || seenMovieIds.has(movie.id)) continue;
    seenMovieIds.add(movie.id);
    const slug = toSlug(movie.title);
    if (!slug || isBlockedMedia(movie.id, 'movie', slug)) continue;
    movieRoutes.push({
      url: `${baseUrl}/torrent/movie/${slug}?id=${movie.id}`,
      lastModified: new Date().toISOString(),
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  const allTv = [
    ...trendingTv,
    ...(popTv1?.results || []),
    ...(popTv2?.results || []),
    ...(popTv3?.results || []),
    ...(topTv1?.results || []),
    ...(topTv2?.results || []),
    ...(topTv3?.results || []),
  ];

  const seenTvIds = new Set();
  const tvRoutes = [];
  for (const tv of allTv) {
    if (!tv?.id || !tv?.name || seenTvIds.has(tv.id)) continue;
    seenTvIds.add(tv.id);
    const slug = toSlug(tv.name);
    if (!slug || isBlockedMedia(tv.id, 'tv', slug)) continue;
    tvRoutes.push({
      url: `${baseUrl}/torrent/tv/${slug}?id=${tv.id}`,
      lastModified: new Date().toISOString(),
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  return [...staticRoutes, ...movieRoutes, ...tvRoutes];
}
