import { NextResponse } from 'next/server';
import { checkRateLimit, extractClientIp, isAllowedDownloadUrl } from '@/utils/api-guard';

const ALLOWED_UPSTREAM_SOURCES = [
  process.env.JACKETT_INTERNAL_URL,
  process.env.JACKETT_API_URL,
  process.env.NEXT_PUBLIC_JACKETT_API_URL,
  'https://jackett.youplex.site',
].filter(Boolean);

function base32ToHex(base32) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (let i = 0; i < base32.length; i += 1) {
    const val = alphabet.indexOf(base32.charAt(i).toUpperCase());
    if (val >= 0) bits += val.toString(2).padStart(5, '0');
  }
  let hex = '';
  for (let i = 0; i + 4 <= bits.length; i += 4) {
    hex += parseInt(bits.substr(i, 4), 2).toString(16);
  }
  return hex.toUpperCase();
}

function extractMagnetInfo(magnetUrl) {
  if (!magnetUrl || !magnetUrl.startsWith('magnet:')) {
    return { infoHash: '', trackers: [], title: '' };
  }

  let infoHash = '';
  const hashMatch = magnetUrl.match(/xt=urn:btih:([a-zA-Z0-9]+)/i);
  if (hashMatch) {
    infoHash = hashMatch[1];
    if (infoHash.length === 32) {
      infoHash = base32ToHex(infoHash);
    }
  }

  const dnMatch = magnetUrl.match(/dn=([^&]+)/i);
  const title = dnMatch ? decodeURIComponent(dnMatch[1].replace(/\+/g, ' ')) : '';

  const trackers = [];
  const trMatches = magnetUrl.matchAll(/tr=([^&]+)/gi);
  for (const m of trMatches) {
    try {
      trackers.push(decodeURIComponent(m[1]));
    } catch {
      trackers.push(m[1]);
    }
  }

  return { infoHash, trackers, title };
}

function buildMagnetFromHash(hash, title) {
  if (!hash) return '';
  const trackers = [
    'udp://tracker.opentrackr.org:1337/announce',
    'udp://open.stealth.si:80/announce',
    'udp://tracker.torrent.eu.org:451/announce',
  ];
  let magnet = `magnet:?xt=urn:btih:${hash.toUpperCase()}`;
  if (title) magnet += `&dn=${encodeURIComponent(title)}`;
  magnet += trackers.map((t) => `&tr=${encodeURIComponent(t)}`).join('');
  return magnet;
}

/**
 * Fetch true .torrent file from major BitTorrent cache networks by infohash
 */
async function fetchTorrentFromCache(infoHash) {
  if (!infoHash) return null;
  const hash = infoHash.toUpperCase();

  const cacheUrls = [
    `https://itorrents.org/torrent/${hash}.torrent`,
    `https://torrage.info/torrent.php?h=${hash}`,
    `https://btcache.me/torrent/${hash}`,
  ];

  for (const url of cacheUrls) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)',
          Accept: 'application/x-bittorrent, */*',
        },
        signal: AbortSignal.timeout(6000),
      });

      if (res.ok) {
        const buffer = await res.arrayBuffer();
        if (buffer.byteLength > 60) {
          const firstByte = new Uint8Array(buffer.slice(0, 1))[0];
          // 0x64 is ASCII 'd' in bencode (dictionary root)
          if (firstByte === 0x64) {
            return Buffer.from(buffer);
          }
        }
      }
    } catch {
      // Continue to next cache
    }
  }

  return null;
}

/**
 * Creates response for binary .torrent download
 */
function makeTorrentResponse(buffer, cleanTitle) {
  const safeFilename = `${encodeURIComponent(cleanTitle.replace(/[\\/:*?"<>|]/g, '').trim() || 'torrent')}.torrent`;

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      'Content-Type': 'application/x-bittorrent',
      'Content-Disposition': `attachment; filename="${safeFilename}"; filename*=UTF-8''${safeFilename}`,
      'Cache-Control': 'public, max-age=86400',
    },
  });
}

function noTorrentCachedResponse(magnetUri, hash, title) {
  const fallbackMagnet = magnetUri || buildMagnetFromHash(hash, title);
  return NextResponse.json(
    {
      error: 'No .torrent file cached for this release; use the magnet link instead.',
      fallbackMagnet: fallbackMagnet || null,
    },
    { status: 404 }
  );
}

/**
 * Torrent Download & Magnet Resolver Proxy
 * Validates upstream URLs against SSRF and serves real .torrent files or fallback magnet URIs.
 */
export async function GET(request) {
  const clientIp = extractClientIp(request);
  const rate = checkRateLimit(`download:${clientIp}`, { maxRequests: 60, windowMs: 60_000 });
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Rate limit exceeded. Please try again shortly.' },
      {
        status: 429,
        headers: { 'Retry-After': String(Math.max(1, Math.ceil((rate.resetAt - Date.now()) / 1000))) },
      }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawUrl = searchParams.get('url') || '';
  const rawTitle = searchParams.get('title') || searchParams.get('file') || 'download';
  const format = searchParams.get('format');
  const hashParam = searchParams.get('hash') || searchParams.get('infoHash') || '';

  if (!rawUrl && !hashParam) {
    return NextResponse.json({ error: 'Missing url or hash parameter' }, { status: 400 });
  }

  const targetUrl = rawUrl.replace(/&amp;/g, '&').trim();
  const cleanTitle = rawTitle.replace(/[\\/:*?"<>|]/g, '').trim() || 'torrent';

  // 1. If targetUrl is ALREADY a magnet link:
  if (targetUrl.startsWith('magnet:')) {
    if (format === 'json') {
      return NextResponse.json({ type: 'magnet', magnetUrl: targetUrl, title: cleanTitle });
    }

    const { infoHash } = extractMagnetInfo(targetUrl);
    const targetHash = infoHash || hashParam;

    if (targetHash) {
      const cachedTorrent = await fetchTorrentFromCache(targetHash);
      if (cachedTorrent) {
        return makeTorrentResponse(cachedTorrent, cleanTitle);
      }
    }

    return noTorrentCachedResponse(targetUrl, targetHash, cleanTitle);
  }

  // 2. If targetUrl is HTTP/HTTPS (e.g. Jackett download link)
  if (targetUrl.startsWith('http://') || targetUrl.startsWith('https://')) {
    if (!isAllowedDownloadUrl(targetUrl, ALLOWED_UPSTREAM_SOURCES)) {
      return NextResponse.json({ error: 'Upstream URL is not allowed' }, { status: 403 });
    }

    try {
      const upstreamRes = await fetch(targetUrl, {
        method: 'GET',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)',
          Accept: 'application/x-bittorrent, */*',
        },
        redirect: 'manual',
        signal: AbortSignal.timeout(10000),
      });

      // Check for redirects
      if ([301, 302, 303, 307, 308].includes(upstreamRes.status)) {
        const redirectLocation = upstreamRes.headers.get('location');

        if (redirectLocation) {
          if (redirectLocation.startsWith('magnet:')) {
            if (format === 'json') {
              return NextResponse.json({ type: 'magnet', magnetUrl: redirectLocation, title: cleanTitle });
            }

            const { infoHash } = extractMagnetInfo(redirectLocation);
            const targetHash = infoHash || hashParam;

            if (targetHash) {
              const cachedTorrent = await fetchTorrentFromCache(targetHash);
              if (cachedTorrent) {
                return makeTorrentResponse(cachedTorrent, cleanTitle);
              }
            }

            return noTorrentCachedResponse(redirectLocation, targetHash, cleanTitle);
          }

          if (redirectLocation.startsWith('http://') || redirectLocation.startsWith('https://')) {
            if (!isAllowedDownloadUrl(redirectLocation, ALLOWED_UPSTREAM_SOURCES)) {
              return NextResponse.json({ error: 'Upstream redirect URL is not allowed' }, { status: 403 });
            }

            const secondRes = await fetch(redirectLocation, {
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                Accept: '*/*',
              },
              redirect: 'error',
              signal: AbortSignal.timeout(10000),
            });

            if (secondRes.ok) {
              const arrayBuffer = await secondRes.arrayBuffer();
              const buf = Buffer.from(arrayBuffer);
              if (buf.length > 0 && buf[0] === 0x64) {
                return makeTorrentResponse(buf, cleanTitle);
              }
            }
          }
        }
      }

      // Direct 200 OK
      if (upstreamRes.ok) {
        const contentType = upstreamRes.headers.get('content-type') || '';

        if (
          contentType.includes('application/x-bittorrent') ||
          contentType.includes('octet-stream') ||
          contentType.includes('binary') ||
          !contentType.includes('text/html')
        ) {
          const arrayBuffer = await upstreamRes.arrayBuffer();
          const buffer = Buffer.from(arrayBuffer);

          // Verify it's not an HTML error page
          const snippet = buffer.slice(0, 100).toString('utf8');
          if (snippet.includes('<html') || snippet.includes('<!DOCTYPE')) {
            const fullText = buffer.toString('utf8');
            const magnetMatch = fullText.match(/magnet:\?[^"'\s<>]+/i);
            if (magnetMatch) {
              const magnetUri = magnetMatch[0];
              if (format === 'json') {
                return NextResponse.json({ type: 'magnet', magnetUrl: magnetUri, title: cleanTitle });
              }
              const { infoHash } = extractMagnetInfo(magnetUri);
              const targetHash = infoHash || hashParam;
              const cachedTorrent = await fetchTorrentFromCache(targetHash);
              if (cachedTorrent) {
                return makeTorrentResponse(cachedTorrent, cleanTitle);
              }
              return noTorrentCachedResponse(magnetUri, targetHash, cleanTitle);
            }
            return NextResponse.json({ error: 'Tracker returned invalid torrent data' }, { status: 502 });
          }

          if (format === 'json') {
            return NextResponse.json({ type: 'torrent', title: cleanTitle });
          }

          return makeTorrentResponse(buffer, cleanTitle);
        }

        // If text/html was returned, inspect if it contains magnet
        const htmlText = await upstreamRes.text();
        const magnetMatch = htmlText.match(/magnet:\?[^"'\s<>]+/i);
        if (magnetMatch) {
          const magnetUri = magnetMatch[0];
          if (format === 'json') {
            return NextResponse.json({ type: 'magnet', magnetUrl: magnetUri, title: cleanTitle });
          }
          const { infoHash } = extractMagnetInfo(magnetUri);
          const targetHash = infoHash || hashParam;
          const cachedTorrent = await fetchTorrentFromCache(targetHash);
          if (cachedTorrent) {
            return makeTorrentResponse(cachedTorrent, cleanTitle);
          }
          return noTorrentCachedResponse(magnetUri, targetHash, cleanTitle);
        }
      }
    } catch (err) {
      console.warn('Direct HTTP torrent download failed, falling back to cache lookup:', err.message);
    }
  } else if (targetUrl) {
    return NextResponse.json({ error: 'Unsupported URL protocol' }, { status: 400 });
  }

  // 3. If direct download failed or only hashParam exists, try public torrent cache
  if (hashParam) {
    const cachedTorrent = await fetchTorrentFromCache(hashParam);
    if (cachedTorrent) {
      return makeTorrentResponse(cachedTorrent, cleanTitle);
    }

    return noTorrentCachedResponse('', hashParam, cleanTitle);
  }

  return NextResponse.json(
    { error: 'Failed to retrieve .torrent file' },
    { status: 502 }
  );
}
