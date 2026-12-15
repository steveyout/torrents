import { NextResponse } from 'next/server';
import { checkRateLimit, extractClientIp } from '@/utils/api-guard';
import {
  isIgdbConfigured,
  getGamesByCategory,
  searchIgdbGames,
  getIgdbGameDetails,
} from '@/actions/igdb';

// ----------------------------------------------------------------------

export async function GET(request) {
  const clientIp = extractClientIp(request);
  const rate = checkRateLimit(`igdb:${clientIp}`, { maxRequests: 40, windowMs: 60_000 });
  if (!rate.allowed) {
    return NextResponse.json(
      { configured: true, error: 'Rate limit exceeded.', games: [] },
      { status: 429 }
    );
  }

  if (!isIgdbConfigured()) {
    return NextResponse.json({ configured: false, games: [] });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');
  const q = (searchParams.get('q') || '').trim();
  const category = (searchParams.get('category') || 'popular').trim().toLowerCase();
  const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '18', 10) || 18, 1), 30);

  try {
    if (id) {
      const game = await getIgdbGameDetails(id);
      return NextResponse.json(
        { configured: true, game, games: game ? [game] : [] },
        { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } }
      );
    }

    const games = q
      ? await searchIgdbGames(q, limit)
      : await getGamesByCategory(category, limit);

    return NextResponse.json(
      { configured: true, games },
      { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } }
    );
  } catch (err) {
    console.error('[IGDB API Error]:', err);
    return NextResponse.json(
      { configured: true, error: err.message || 'Failed to query IGDB', games: [] },
      { status: 502 }
    );
  }
}
