import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import BLOCKED_URLS from '@/config/dmca-blocked.json';
import { getMovieOrShow, getRecommendations, searchMedia } from '@/actions/api';
import { TorrentDetailView } from '@/sections/movies/view/torrent-detail-view';

// ----------------------------------------------------------------------

function isDmcaBlocked(type, titleSlug, id) {
  const currentPath = `/torrent/${type}/${titleSlug}`.replace(/\/+$/, '').toLowerCase();
  const watchPath = `/watch/${type}/${titleSlug}`.replace(/\/+$/, '').toLowerCase();

  return BLOCKED_URLS.some((item) => {
    if (item.id && id && String(item.id) === String(id)) {
      return true;
    }
    if (item.pathname) {
      const blocked = item.pathname.replace(/\/+$/, '').toLowerCase();
      const blockedTorrent = blocked.replace(/^\/watch/, '/torrent');
      if (
        currentPath === blocked ||
        currentPath === blockedTorrent ||
        watchPath === blocked
      ) {
        return true;
      }
    }
    return false;
  });
}

export default async function TorrentDetailPage({ params, searchParams }) {
  const resolvedParams = await params;
  const resolvedSearchParams = await searchParams;

  const type = resolvedParams?.type || 'movie';
  const titleSlug = resolvedParams?.title || '';
  const id = resolvedSearchParams?.id || '';

  if (isDmcaBlocked(type, titleSlug, id)) {
    notFound();
  }

  let media = null;
  let resolvedId = id;
  let recommendations = [];

  try {
    if (!resolvedId && titleSlug) {
      const cleanQuery = decodeURIComponent(titleSlug).replace(/-/g, ' ');
      const searchRes = await searchMedia(cleanQuery);
      if (searchRes?.results?.length > 0) {
        resolvedId = String(searchRes.results[0].id);
      }
    }

    if (resolvedId) {
      const [mediaData, recData] = await Promise.all([
        getMovieOrShow(type, resolvedId),
        getRecommendations(type, resolvedId).catch(() => ({ results: [] })),
      ]);
      media = mediaData;
      recommendations = recData?.results || [];
    }
  } catch {
    media = null;
  }

  return (
    <Suspense fallback={null}>
      <TorrentDetailView
        initialMedia={media}
        initialRecommendations={recommendations}
        type={type}
        titleSlug={titleSlug}
        mediaId={resolvedId}
      />
    </Suspense>
  );
}
