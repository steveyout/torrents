/**
 * Official IGDB (Twitch Developer API) Client
 * Server-side helper for game discovery, search, and detail pages.
 */

const TOKEN_URL = 'https://id.twitch.tv/oauth2/token';
const IGDB_GAMES_URL = 'https://api.igdb.com/v4/games';

let cachedToken = {
  accessToken: '',
  expiresAt: 0,
};

const igdbCache = new Map();
const CACHE_TTL_MS = 10 * 60 * 1000;

function getCached(key) {
  const entry = igdbCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    igdbCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached(key, data) {
  if (igdbCache.size > 150) {
    const firstKey = igdbCache.keys().next().value;
    igdbCache.delete(firstKey);
  }
  igdbCache.set(key, { data, timestamp: Date.now() });
}

export function isIgdbConfigured() {
  return Boolean(process.env.IGDB_CLIENT_ID && process.env.IGDB_CLIENT_SECRET);
}

export function toIgdbImageUrl(url, size = 'cover_big') {
  if (!url) return '';
  const withProto = url.startsWith('//') ? `https:${url}` : url;
  return withProto.replace(/\/t_[a-z0-9_]+\//i, `/t_${size}/`);
}

export function normalizeIgdbGame(game) {
  if (!game) return null;

  const posterUrl = toIgdbImageUrl(game.cover?.url, 'cover_big');
  const backdropRaw =
    game.artworks?.[0]?.url || game.screenshots?.[0]?.url || game.cover?.url || '';
  const backdropUrl = toIgdbImageUrl(backdropRaw, '1080p');

  const releaseDate = game.first_release_date
    ? new Date(game.first_release_date * 1000).toISOString().slice(0, 10)
    : '';

  const voteAverage =
    typeof game.total_rating === 'number'
      ? Number((game.total_rating / 10).toFixed(1))
      : 0;

  const companies = Array.isArray(game.involved_companies) ? game.involved_companies : [];
  const developers = companies
    .filter((c) => c.developer && c.company?.name)
    .map((c) => c.company.name);
  const publishers = companies
    .filter((c) => c.publisher && c.company?.name)
    .map((c) => c.company.name);

  const screenshots = Array.isArray(game.screenshots)
    ? game.screenshots.map((s) => toIgdbImageUrl(s.url, 'screenshot_big')).filter(Boolean)
    : [];

  const similarGames = Array.isArray(game.similar_games)
    ? game.similar_games
        .filter((sg) => sg && sg.id && sg.name && sg.cover?.url)
        .slice(0, 12)
        .map((sg) => ({
          id: sg.id,
          media_type: 'game',
          title: sg.name,
          name: sg.name,
          poster_path: toIgdbImageUrl(sg.cover?.url, 'cover_big'),
          backdrop_path: toIgdbImageUrl(
            sg.artworks?.[0]?.url || sg.screenshots?.[0]?.url || sg.cover?.url,
            '1080p'
          ),
          vote_average:
            typeof sg.total_rating === 'number'
              ? Number((sg.total_rating / 10).toFixed(1))
              : 0,
          release_date: sg.first_release_date
            ? new Date(sg.first_release_date * 1000).toISOString().slice(0, 10)
            : '',
        }))
    : [];

  return {
    id: game.id,
    media_type: 'game',
    title: game.name,
    name: game.name,
    poster_path: posterUrl,
    backdrop_path: backdropUrl,
    vote_average: voteAverage,
    vote_count: game.total_rating_count || 0,
    release_date: releaseDate,
    overview: game.summary || game.storyline || '',
    genres: Array.isArray(game.genres)
      ? game.genres.map((g) => ({ id: g.id, name: g.name })).filter((g) => g.name)
      : [],
    platforms: Array.isArray(game.platforms)
      ? game.platforms.map((p) => p.abbreviation || p.name).filter(Boolean)
      : [],
    developers,
    publishers,
    screenshots,
    similar_games: similarGames,
  };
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

async function queryIgdb(apicalypseQuery) {
  const clientId = process.env.IGDB_CLIENT_ID || '';
  const clientSecret = process.env.IGDB_CLIENT_SECRET || '';
  if (!clientId || !clientSecret) return [];

  const accessToken = await getTwitchAppToken(clientId, clientSecret);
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

  const raw = await res.json();
  return Array.isArray(raw) ? raw : [];
}

const BASE_FIELDS =
  'name,cover.url,artworks.url,screenshots.url,total_rating,total_rating_count,first_release_date,genres.name,platforms.abbreviation,platforms.name,summary';

export async function getGamesByCategory(category = 'popular', limit = 18) {
  if (!isIgdbConfigured()) return [];

  const safeLimit = Math.min(Math.max(Number(limit) || 18, 1), 30);
  const cacheKey = `cat_${category}_${safeLimit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const nowSec = Math.floor(Date.now() / 1000);
  const eighteenMonthsAgo = nowSec - 18 * 30 * 86400;

  let query = '';
  if (category === 'recent') {
    query = `fields ${BASE_FIELDS}; where first_release_date >= ${eighteenMonthsAgo} & first_release_date <= ${nowSec} & cover != null & total_rating_count > 5; sort first_release_date desc; limit ${safeLimit};`;
  } else if (category === 'top_rated') {
    query = `fields ${BASE_FIELDS}; where total_rating_count > 50 & total_rating != null & cover != null; sort total_rating desc; limit ${safeLimit};`;
  } else if (category === 'upcoming') {
    query = `fields ${BASE_FIELDS}; where first_release_date > ${nowSec} & cover != null; sort hypes desc; limit ${safeLimit};`;
  } else {
    // popular
    query = `fields ${BASE_FIELDS}; where total_rating_count > 30 & cover != null & first_release_date != null; sort total_rating_count desc; limit ${safeLimit};`;
  }

  try {
    const raw = await queryIgdb(query);
    const normalized = raw.map(normalizeIgdbGame).filter(Boolean);
    setCached(cacheKey, normalized);
    return normalized;
  } catch (err) {
    console.error(`[IGDB getGamesByCategory(${category})]:`, err.message);
    return [];
  }
}

export async function searchIgdbGames(queryStr, limit = 18) {
  if (!isIgdbConfigured() || !queryStr || !queryStr.trim()) return [];

  const safeLimit = Math.min(Math.max(Number(limit) || 18, 1), 30);
  const sanitized = queryStr.replace(/"/g, '').trim();
  const cacheKey = `search_${sanitized.toLowerCase()}_${safeLimit}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const apicalypseQuery = `search "${sanitized}"; fields ${BASE_FIELDS}; where cover != null; limit ${safeLimit};`;

  try {
    const raw = await queryIgdb(apicalypseQuery);
    const normalized = raw.map(normalizeIgdbGame).filter(Boolean);
    setCached(cacheKey, normalized);
    return normalized;
  } catch (err) {
    console.error('[IGDB searchIgdbGames]:', err.message);
    return [];
  }
}

export async function getIgdbGameDetails(id) {
  if (!isIgdbConfigured() || !id) return null;

  const numericId = parseInt(id, 10);
  if (!numericId || Number.isNaN(numericId)) return null;

  const cacheKey = `detail_${numericId}`;
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const detailFields = `${BASE_FIELDS},storyline,involved_companies.developer,involved_companies.publisher,involved_companies.company.name,similar_games.id,similar_games.name,similar_games.cover.url,similar_games.artworks.url,similar_games.screenshots.url,similar_games.total_rating,similar_games.total_rating_count,similar_games.first_release_date`;
  const apicalypseQuery = `fields ${detailFields}; where id = ${numericId}; limit 1;`;

  try {
    const raw = await queryIgdb(apicalypseQuery);
    const game = raw[0] ? normalizeIgdbGame(raw[0]) : null;
    if (game) setCached(cacheKey, game);
    return game;
  } catch (err) {
    console.error(`[IGDB getIgdbGameDetails(${id})]:`, err.message);
    return null;
  }
}
