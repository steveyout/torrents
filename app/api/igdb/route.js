import { NextResponse } from 'next/server';
import { checkRateLimit, extractClientIp } from '@/utils/api-guard';

// ----------------------------------------------------------------------
// Official IGDB (Twitch Developer API) Integration
// ----------------------------------------------------------------------

const TOKEN_URL = 'https://id.twitch.tv/oauth2/token';
const IGDB_GAMES_URL = 'https://api.igdb.com/v4/games';

let cachedToken = {
  accessToken: '',
  expiresAt: 0,
};

const responseCache = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000;

function getCachedGames(key) {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    responseCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCachedGames(key, data) {
  if (responseCache.size > 100) {
    const firstKey = responseCache.keys().next().value;
    responseCache.delete(firstKey);
  }
  responseCache.set(key, { data, timestamp: Date.now() });
}

async function getTwitchAppToken(clientId, clientSecret) {
  if (cachedToken.accessToken && Date.now() < cachedToken.expiresAt - 60_000) {
    return cachedToken.accessToken;
  }

  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    grant_type: 'client_credentials',
  });

  const res = await fetch(`${TOKEN_URL}?${params.toString()}`, {
    method: 'POST',
    signal: AbortSignal.timeout(6000),
  });

  if (!res.ok) {
    throw new Error(`Twitch OAuth failed with HTTP ${res.status}`);
  }

  const data = await res.json();
  cachedToken = {
    accessToken: data.access_token,
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
  };
  return cachedToken.accessToken;
}

function normalizeGame(game) {
  const coverUrl = game?.cover?.url
    ? `https:${game.cover.url.replace('t_thumb', 't_cover_big')}`
    : '';
  const releaseYear = game?.first_release_date
    ? new Date(game.first_release_date * 1000).getFullYear()
    : null;

  return {
    id: game.id,
    name: game.name,
    coverUrl,
    rating: typeof game.total_rating === 'number' ? Math.round(game.total_rating) : null,
    releaseYear,
    genres: Array.isArray(game.genres) ? game.genres.map((g) => g.name).filter(Boolean) : [],
    platforms: Array.isArray(game.platforms)
      ? game.platforms.map((p) => p.abbreviation || p.name).filter(Boolean)
      : [],
    summary: game.summary || '',
  };
}

export async function GET(request) {
  const clientIp = extractClientIp(request);
  const rate = checkRateLimit(`igdb:${clientIp}`, { maxRequests: 30, windowMs: 60_000 });
  if (!rate.allowed) {
    return NextResponse.json(
      { configured: true, error: 'Rate limit exceeded.', games: [] },
      { status: 429 }
    );
  }

  const clientId = process.env.IGDB_CLIENT_ID || '';
  const clientSecret = process.env.IGDB_CLIENT_SECRET || '';

  if (!clientId || !clientSecret) {
    return NextResponse.json({ configured: false, games: [] });
  }

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') || '').trim();
  const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '12', 10) || 12, 1), 24);

  const cacheKey = `${q.toLowerCase()}_${limit}`;
  const cached = getCachedGames(cacheKey);
  if (cached) {
    return NextResponse.json(cached, {
      headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
    });
  }

  try {
    const accessToken = await getTwitchAppToken(clientId, clientSecret);

    const sanitizedSearch = q.replace(/"/g, '').trim();
    const apicalypseQuery = sanitizedSearch
      ? `search "${sanitizedSearch}"; fields name,cover.url,total_rating,first_release_date,genres.name,platforms.abbreviation,platforms.name,summary; where cover != null; limit ${limit};`
      : `fields name,cover.url,total_rating,first_release_date,genres.name,platforms.abbreviation,platforms.name,summary; where total_rating_count > 40 & cover != null & first_release_date != null; sort total_rating desc; limit ${limit};`;

    const res = await fetch(IGDB_GAMES_URL, {
      method: 'POST',
      headers: {
        'Client-ID': clientId,
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
        'Content-Type': 'text/plain',
      },
      body: apicalypseQuery,
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) {
      throw new Error(`IGDB API failed with HTTP ${res.status}`);
    }

    const rawGames = await res.json();
    const games = Array.isArray(rawGames) ? rawGames.map(normalizeGame) : [];
    const payload = { configured: true, games };
    setCachedGames(cacheKey, payload);

    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
    });
  } catch (err) {
    console.error('[IGDB API Error]:', err);
    return NextResponse.json(
      { configured: true, error: err.message || 'Failed to query IGDB', games: [] },
      { status: 502 }
    );
  }
}
