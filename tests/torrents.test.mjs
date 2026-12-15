import test from 'node:test';
import assert from 'node:assert/strict';

import { parseTorznabXml, parseReleaseMetadata } from '../utils/torznab-parser.js';
import {
  checkRateLimit,
  resetRateLimitsForTest,
  isIndexerTripped,
  recordIndexerSuccess,
  recordIndexerFailure,
  resetCircuitBreakersForTest,
  isAllowedDownloadUrl,
} from '../utils/api-guard.js';
import { getDomainConfig } from '../config/domains.js';

// ----------------------------------------------------------------------

test('parseReleaseMetadata extracts resolution, codec, source, hdr, audio, and season pack', () => {
  const movieMeta = parseReleaseMetadata('Dune.Part.Two.2024.2160p.WEB-DL.DV.HDR10+.DDP5.1.Atmos.x265-GROUP');
  assert.equal(movieMeta.resolution, '4K UHD');
  assert.equal(movieMeta.codec, 'x265');
  assert.equal(movieMeta.source, 'WEB-DL');
  assert.equal(movieMeta.hdr, 'DV');
  assert.equal(movieMeta.audio, 'Atmos');
  assert.equal(movieMeta.isSeasonPack, false);

  const packMeta = parseReleaseMetadata('Breaking.Bad.S01.1080p.BluRay.x264-DEMAND');
  assert.equal(packMeta.resolution, '1080p');
  assert.equal(packMeta.source, 'BluRay');
  assert.equal(packMeta.codec, 'x264');
  assert.equal(packMeta.isSeasonPack, true);

  const epMeta = parseReleaseMetadata('Breaking.Bad.S01E05.720p.HDTV.x264');
  assert.equal(epMeta.resolution, '720p');
  assert.equal(epMeta.isSeasonPack, false);
});

test('parseTorznabXml parses items, unescapes XML entities, and extracts infoHash', () => {
  const sampleXml = `<?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0" xmlns:torznab="http://torznab.com/schemas/2015/feed">
    <channel>
      <item>
        <title>Interstellar.2014.2160p.UHD.BluRay.x265.HDR10.Atmos &amp; Extras</title>
        <link>https://jackett.youplex.site/dl/yts?file=interstellar&amp;pass=1</link>
        <size>21474836480</size>
        <pubDate>Mon, 01 Jan 2024 12:00:00 +0000</pubDate>
        <jackettindexer>yts</jackettindexer>
        <torznab:attr name="seeders" value="142" />
        <torznab:attr name="peers" value="160" />
        <torznab:attr name="category" value="2000" />
        <torznab:attr name="magneturl" value="magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&amp;dn=Interstellar" />
      </item>
    </channel>
  </rss>`;

  const items = parseTorznabXml(sampleXml, 'yts');
  assert.equal(items.length, 1);

  const item = items[0];
  assert.equal(item.title, 'Interstellar.2014.2160p.UHD.BluRay.x265.HDR10.Atmos & Extras');
  assert.equal(item.directUrl, 'https://jackett.youplex.site/dl/yts?file=interstellar&pass=1');
  assert.equal(item.magnetUrl, 'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&dn=Interstellar');
  assert.equal(item.infoHash, '0123456789abcdef0123456789abcdef01234567');
  assert.equal(item.seeders, 142);
  assert.equal(item.leechers, 18);
  assert.equal(item.resolution, '4K UHD');
  assert.equal(item.codec, 'x265');
  assert.equal(item.source, 'BluRay');
  assert.equal(item.hdr, 'HDR10');
  assert.equal(item.audio, 'Atmos');
  assert.equal(item.category, 'Movie');
  assert.equal(item.health, 'healthy');
});

test('isAllowedDownloadUrl permits Jackett & public caches and blocks SSRF targets', () => {
  const allowed = ['https://jackett.youplex.site', 'http://127.0.0.1:9117'];

  assert.equal(isAllowedDownloadUrl('https://jackett.youplex.site/dl/yts/123.torrent', allowed), true);
  assert.equal(isAllowedDownloadUrl('http://127.0.0.1:9117/dl/tpb/456.torrent', allowed), true);
  assert.equal(isAllowedDownloadUrl('https://itorrents.org/torrent/ABCD.torrent', allowed), true);

  assert.equal(isAllowedDownloadUrl('http://169.254.169.254/latest/meta-data/', allowed), false);
  assert.equal(isAllowedDownloadUrl('http://127.0.0.1:22/secret', allowed), false);
  assert.equal(isAllowedDownloadUrl('http://192.168.1.1/admin', allowed), false);
  assert.equal(isAllowedDownloadUrl('http://evil.com/malware.torrent', allowed), false);
  assert.equal(isAllowedDownloadUrl('file:///etc/passwd', allowed), false);
});

test('checkRateLimit enforces sliding window limits', () => {
  resetRateLimitsForTest();
  const base = 1_000_000;

  assert.equal(checkRateLimit('1.2.3.4', { maxRequests: 2, windowMs: 10_000, now: base }).allowed, true);
  assert.equal(checkRateLimit('1.2.3.4', { maxRequests: 2, windowMs: 10_000, now: base + 100 }).allowed, true);
  assert.equal(checkRateLimit('1.2.3.4', { maxRequests: 2, windowMs: 10_000, now: base + 200 }).allowed, false);
  assert.equal(checkRateLimit('1.2.3.4', { maxRequests: 2, windowMs: 10_000, now: base + 10_500 }).allowed, true);
});

test('indexer circuit breaker trips after 3 consecutive failures and resets after cooldown or success', () => {
  resetCircuitBreakersForTest();
  const base = 5_000_000;

  assert.equal(isIndexerTripped('yts', base), false);
  recordIndexerFailure('yts', base);
  recordIndexerFailure('yts', base + 10);
  assert.equal(isIndexerTripped('yts', base + 20), false);

  const third = recordIndexerFailure('yts', base + 30);
  assert.equal(third.tripped, true);
  assert.equal(isIndexerTripped('yts', base + 1000), true);

  // Cooldown expires after 3 minutes
  assert.equal(isIndexerTripped('yts', base + 30 + 3 * 60 * 1000 + 1), false);

  // Success resets failures
  recordIndexerFailure('tpb', base);
  recordIndexerFailure('tpb', base);
  recordIndexerSuccess('tpb', 120);
  const nextFail = recordIndexerFailure('tpb', base);
  assert.equal(nextFail.tripped, false);
});

test('getDomainConfig resolves multi-domain branding accurately', () => {
  assert.equal(getDomainConfig('thepiratebay.cyou').id, 'thepiratebay');
  assert.equal(getDomainConfig('www.torrentgalaxy.monster').id, 'torrentgalaxy');
  assert.equal(getDomainConfig('youplex.cc').id, 'youplex');
  assert.equal(getDomainConfig('localhost:3010').id, 'youplex');
});
