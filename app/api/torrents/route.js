import { NextResponse } from 'next/server';
import { getDomainConfig } from '@/config/domains';
import { parseTorznabXml } from '@/utils/torznab-parser';
import {
  checkRateLimit,
  extractClientIp,
  isIndexerTripped,
  recordIndexerSuccess,
  recordIndexerFailure,
} from '@/utils/api-guard';

// ----------------------------------------------------------------------

const JACKETT_URL =
  process.env.JACKETT_INTERNAL_URL ||
  process.env.JACKETT_API_URL ||
  process.env.NEXT_PUBLIC_JACKETT_API_URL ||
  'https://jackett.youplex.site';

const JACKETT_KEY =
  process.env.JACKETT_API_KEY ||
  process.env.NEXT_PUBLIC_JACKETT_API_KEY ||
  '';

// Category mapping to primary Torznab category numbers (single IDs to avoid tracker query parsing errors)
const CATEGORY_MAP = {
  all: '',
  movies: '2000',
  tv: '5000',
  games: '4000',
  music: '3000',
  audio: '3000',
  books: '7000',
};

// All verified healthy, working indexers
export const ALL_WORKING_INDEXERS = [
  'thepiratebay',
  'torrentgalaxyclone',
  'yts',
  'limetorrents',
  'therarbg',
  'nyaasi',
  'torrentdownload',
  'internetarchive',
  'rutor',
  'torrentproject2',
];

// Fallback indexers per category
const CATEGORY_INDEXERS = {
  movies: ['yts', 'thepiratebay', 'torrentgalaxyclone', 'limetorrents', 'therarbg', 'nyaasi', 'torrentdownload'],
  tv: ['thepiratebay', 'torrentgalaxyclone', 'limetorrents', 'therarbg', 'nyaasi', 'rutor', 'torrentdownload'],
  games: ['thepiratebay', 'torrentgalaxyclone', 'limetorrents', 'therarbg', 'nyaasi'],
  music: ['thepiratebay', 'limetorrents', 'internetarchive', 'torrentproject2'],
  audio: ['thepiratebay', 'internetarchive', 'limetorrents'],
  books: ['thepiratebay', 'internetarchive', 'limetorrents'],
  all: ['yts', 'thepiratebay', 'torrentgalaxyclone', 'limetorrents', 'therarbg', 'nyaasi', 'rutor'],
};

// Simple in-memory response cache (5 min TTL)
const cache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

function getCached(key) {
  const item = cache.get(key);
  if (!item) return null;
  if (Date.now() - item.timestamp > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return item.data;
}

function setCached(key, data) {
  if (cache.size > 200) {
    const firstKey = cache.keys().next().value;
    cache.delete(firstKey);
  }
  cache.set(key, { data, timestamp: Date.now() });
}

// ----------------------------------------------------------------------

export async function GET(request) {
  const clientIp = extractClientIp(request);
  const rate = checkRateLimit(`torrents:${clientIp}`, { maxRequests: 40, windowMs: 60_000 });
  if (!rate.allowed) {
    return NextResponse.json(
      { success: false, error: 'Rate limit exceeded. Please try again shortly.', torrents: [] },
      {
        status: 429,
        headers: { 'Retry-After': String(Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000))) },
      }
    );
  }

  if (!JACKETT_KEY) {
    return NextResponse.json(
      { success: false, error: 'Jackett API key is not configured on the server.', torrents: [] },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get('q') || '';
  const category = (searchParams.get('category') || 'all').toLowerCase();
  const year = searchParams.get('year') || '';
  const season = searchParams.get('season') || '';
  const episode = searchParams.get('episode') || searchParams.get('ep') || '';
  const limit = Math.min(Math.max(parseInt(searchParams.get('limit') || '40', 10) || 40, 1), 100);
  const isDebug = searchParams.get('debug') === 'true';

  const host =
    request.headers.get('x-forwarded-host') ||
    request.headers.get('host') ||
    '';
  const domainConfig = getDomainConfig(host);

  const requestedIndexers = (searchParams.get('indexers') || searchParams.get('indexer') || '').trim();

  // Construct query string
  let finalSearchQuery = q.trim();
  if (season) {
    const sStr = String(season).padStart(2, '0');
    if (episode) {
      const eStr = String(episode).padStart(2, '0');
      finalSearchQuery = `${finalSearchQuery} S${sStr}E${eStr}`;
    } else {
      finalSearchQuery = `${finalSearchQuery} S${sStr}`;
    }
  } else if (year && !finalSearchQuery.includes(year)) {
    finalSearchQuery = `${finalSearchQuery} ${year}`;
  }

  // Handle empty search for non-movie categories (e.g. Games, Music, Books on home tabs)
  if (!finalSearchQuery) {
    if (category === 'games') finalSearchQuery = 'PC';
    else if (category === 'music') finalSearchQuery = 'flac';
    else if (category === 'audio') finalSearchQuery = 'audiobook';
    else if (category === 'books') finalSearchQuery = 'epub';
  }

  const cacheKey = `${domainConfig.id}_${category}_${finalSearchQuery}_${limit}_${requestedIndexers}`;
  if (!isDebug) {
    const cachedData = getCached(cacheKey);
    if (cachedData && cachedData.torrents && cachedData.torrents.length > 0) {
      return NextResponse.json(cachedData, {
        headers: { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300' },
      });
    }
  }

  const catCode = CATEGORY_MAP[category] || '';
  const candidateIndexers =
    domainConfig.priorityIndexers[category] ||
    domainConfig.priorityIndexers.all ||
    CATEGORY_INDEXERS[category] ||
    CATEGORY_INDEXERS.all;

  // Determine which indexers to query
  let targetIndexers = [];

  if (requestedIndexers && requestedIndexers.toLowerCase() !== 'all') {
    targetIndexers = requestedIndexers
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((idx) => ALL_WORKING_INDEXERS.includes(idx));
  }

  if (targetIndexers.length === 0) {
    targetIndexers = candidateIndexers.slice(0, 5);
  }

  // Filter out indexers whose circuit breaker is currently open (fallback to all if every one is tripped)
  const healthyIndexers = targetIndexers.filter((idx) => !isIndexerTripped(idx));
  const activeIndexers = healthyIndexers.length > 0 ? healthyIndexers : targetIndexers;

  try {
    const allItems = [];
    const queriedIndexers = [];
    const indexerStats = [];

    const fetchIndexer = async (indexerId, queryStr, useCat = true) => {
      const candidateBaseUrls = [
        JACKETT_URL,
        ...(JACKETT_URL.includes('127.0.0.1') || JACKETT_URL.includes('localhost')
          ? []
          : ['http://127.0.0.1:9117', 'http://localhost:9117']),
      ];

      let lastError = null;
      let lastStatus = null;
      const startedAt = Date.now();

      for (const baseUrl of candidateBaseUrls) {
        try {
          const url = new URL(`${baseUrl}/torznab/${indexerId}/api`);
          url.searchParams.set('apikey', JACKETT_KEY);
          url.searchParams.set('t', 'search');
          if (queryStr) url.searchParams.set('q', queryStr);

          if (
            useCat &&
            catCode &&
            indexerId !== 'yts' &&
            indexerId !== 'thepiratebay' &&
            indexerId !== 'torrentgalaxyclone'
          ) {
            url.searchParams.set('cat', catCode);
          }

          const res = await fetch(url.toString(), {
            signal: AbortSignal.timeout(5000),
            headers: {
              Accept: 'application/rss+xml, application/xml, text/xml',
              'User-Agent': 'Youplex-Torrents/2.0',
            },
          });

          lastStatus = res.status;
          if (!res.ok) {
            lastError = `HTTP ${res.status} from ${baseUrl}`;
            continue;
          }

          const xmlText = await res.text();
          const items = parseTorznabXml(xmlText, indexerId);
          const latencyMs = Date.now() - startedAt;
          recordIndexerSuccess(indexerId, latencyMs);
          return { indexer: indexerId, count: items.length, items, usedUrl: baseUrl, latencyMs, ok: true };
        } catch (err) {
          lastError = `${err.message} from ${baseUrl}`;
        }
      }

      const latencyMs = Date.now() - startedAt;
      recordIndexerFailure(indexerId);
      return { indexer: indexerId, count: 0, items: [], error: lastError, status: lastStatus, latencyMs, ok: false };
    };

    const fetchPromises = activeIndexers.map((indexerId) => fetchIndexer(indexerId, finalSearchQuery, true));
    const results = await Promise.allSettled(fetchPromises);
    const debugDetails = [];

    for (const r of results) {
      if (r.status === 'fulfilled' && r.value) {
        queriedIndexers.push(r.value.indexer);
        indexerStats.push({
          indexer: r.value.indexer,
          count: r.value.count || 0,
          latencyMs: r.value.latencyMs || 0,
          ok: Boolean(r.value.ok),
        });
        debugDetails.push({
          indexer: r.value.indexer,
          count: r.value.items?.length || 0,
          usedUrl: r.value.usedUrl,
          error: r.value.error,
        });
        if (r.value.items && r.value.items.length > 0) {
          allItems.push(...r.value.items);
        }
      } else {
        debugDetails.push({ error: r.reason?.message });
      }
    }

    // Fallback if initial query returned 0 items: try sanitized queries (without colons, dashes, or year)
    if (allItems.length === 0 && finalSearchQuery) {
      const cleanWithYear = finalSearchQuery.replace(/[:\-–—_.]/g, ' ').replace(/\s+/g, ' ').trim();
      const rawTitleNoYear = q.replace(/[:\-–—_.]/g, ' ').replace(/\s+/g, ' ').trim();
      const fallbackCandidates = [cleanWithYear, rawTitleNoYear, q.trim()].filter(
        (val, idx, arr) => val && arr.indexOf(val) === idx && val !== finalSearchQuery
      );

      for (const fallbackQ of fallbackCandidates) {
        if (allItems.length > 0) break;
        const fallbackPromises = activeIndexers.slice(0, 3).map((indexerId) => fetchIndexer(indexerId, fallbackQ, false));
        const fallbackRes = await Promise.allSettled(fallbackPromises);
        for (const fb of fallbackRes) {
          if (fb.status === 'fulfilled' && fb.value && fb.value.items?.length > 0) {
            allItems.push(...fb.value.items);
          }
        }
      }
    }

    // Deduplicate by infohash or normalized title
    const seen = new Set();
    const uniqueItems = [];

    for (const item of allItems) {
      const hashKey = item.infoHash || item.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!seen.has(hashKey)) {
        seen.add(hashKey);
        uniqueItems.push(item);
      }
    }

    // Sort by seeders descending
    uniqueItems.sort((a, b) => (b.seeders || 0) - (a.seeders || 0));

    const finalResults = {
      success: true,
      domain: domainConfig.id,
      brand: domainConfig.brand,
      query: finalSearchQuery,
      category,
      indexers: queriedIndexers,
      indexerStats,
      total: uniqueItems.length,
      torrents: uniqueItems.slice(0, limit),
    };

    if (isDebug || uniqueItems.length === 0) {
      finalResults._debug = {
        jackettConfiguredUrl: JACKETT_URL,
        attempts: debugDetails,
      };
    }

    if (uniqueItems.length > 0) {
      setCached(cacheKey, finalResults);
    }

    return NextResponse.json(finalResults, {
      headers: isDebug ? undefined : { 'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300' },
    });
  } catch (err) {
    console.error('[API Torrents Error]:', err);
    return NextResponse.json(
      { success: false, error: err.message, torrents: [] },
      { status: 500 }
    );
  }
}
