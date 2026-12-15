/**
 * Torznab XML parser and release metadata extractor.
 */

export function extractInfoHash(magnet) {
  if (!magnet) return '';
  const match = magnet.match(/urn:btih:([a-zA-Z0-9]+)/i);
  return match ? match[1].toLowerCase() : '';
}

export function cleanTorrentTitle(title) {
  if (!title) return '';
  return title
    .replace(
      /\b(1080p|720p|2160p|480p|4k|uhd|hdr|hdr10\+?|dv|dolby\s*vision|hevc|x264|x265|h264|h265|av1|aac|dts|atmos|truehd|ddp5\.1|bluray|blu-ray|remux|web-dl|webrip|brrip|hdrip|repack)\b/gi,
      ''
    )
    .replace(/[\[\]._-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatBytes(bytes) {
  const num = parseInt(bytes, 10);
  if (!num || Number.isNaN(num) || num <= 0) return 'Unknown';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(num) / Math.log(1024)), units.length - 1);
  return `${(num / 1024 ** i).toFixed(2)} ${units[i]}`;
}

export function detectResolution(title) {
  const t = (title || '').toUpperCase();
  if (t.includes('2160P') || t.includes('4K') || t.includes('UHD')) return '4K UHD';
  if (t.includes('1080P') || t.includes('FHD')) return '1080p';
  if (t.includes('720P')) return '720p';
  if (t.includes('480P')) return '480p';
  if (/\bHD\b/.test(t)) return '720p';
  return 'SD';
}

export function parseReleaseMetadata(title = '') {
  const resolution = detectResolution(title);

  let codec = '';
  if (/\b(x265|h\.?265|hevc)\b/i.test(title)) codec = 'x265';
  else if (/\bav1\b/i.test(title)) codec = 'AV1';
  else if (/\b(x264|h\.?264|avc)\b/i.test(title)) codec = 'x264';

  let source = '';
  if (/\bremux\b/i.test(title)) source = 'REMUX';
  else if (/\b(blu-?ray|bdrip|brrip)\b/i.test(title)) source = 'BluRay';
  else if (/\bweb-?dl\b/i.test(title)) source = 'WEB-DL';
  else if (/\bwebrip\b/i.test(title)) source = 'WEBRip';
  else if (/\bhdrip\b/i.test(title)) source = 'HDRip';

  let hdr = '';
  if (/\b(dv|dolby\.?vision)\b/i.test(title)) hdr = 'DV';
  else if (/\bhdr10\+/i.test(title)) hdr = 'HDR10+';
  else if (/\bhdr10\b/i.test(title)) hdr = 'HDR10';
  else if (/\bhdr\b/i.test(title)) hdr = 'HDR';

  let audio = '';
  if (/\batmos\b/i.test(title)) audio = 'Atmos';
  else if (/\btruehd\b/i.test(title)) audio = 'TrueHD';
  else if (/\bdts(?:-?hd)?\b/i.test(title)) audio = 'DTS';
  else if (/\b(ddp?5\.?1|eac3)\b/i.test(title)) audio = 'DDP5.1';
  else if (/\bflac\b/i.test(title)) audio = 'FLAC';
  else if (/\baac\b/i.test(title)) audio = 'AAC';

  const isSeasonPack =
    /\bS\d{1,2}\b(?!E\d)/i.test(title) || /\b(complete|season\s*\d+)\b/i.test(title);

  return { resolution, codec, source, hdr, audio, isSeasonPack };
}

export function formatIndexerName(name) {
  if (!name) return 'Tracker';
  const clean = name.replace(/clone/i, '').replace(/[^a-zA-Z0-9]/g, '');
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : 'Tracker';
}

export function formatCategory(cat) {
  if (!cat) return '';
  const c = String(cat);
  if (c.startsWith('2')) return 'Movie';
  if (c.startsWith('5')) return 'TV Show';
  if (c.startsWith('1') || c.startsWith('4')) return 'Game';
  if (c.startsWith('3')) return 'Audio';
  if (c.startsWith('7')) return 'Book';
  return '';
}

function unescapeXmlEntities(str) {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function parseTorznabXml(xmlText, indexerName) {
  if (!xmlText || typeof xmlText !== 'string') return [];

  const items = [];
  const itemMatches = xmlText.match(/<item[\s\S]*?<\/item>/gi) || [];

  for (const itemXml of itemMatches) {
    const getTag = (tag) => {
      const match = itemXml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      return match ? match[1].trim().replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1') : '';
    };

    const getAttr = (name) => {
      const match =
        itemXml.match(
          new RegExp(`<torznab:attr[^>]*name=["']${name}["'][^>]*value=["']([^"']*)["']`, 'i')
        ) ||
        itemXml.match(
          new RegExp(`<torznab:attr[^>]*value=["']([^"']*)["'][^>]*name=["']${name}["']`, 'i')
        );
      return match ? match[1] : '';
    };

    const enclosureMatch = itemXml.match(/<enclosure[^>]*url=["']([^"']*)["']/i);
    const enclosureUrl = enclosureMatch ? unescapeXmlEntities(enclosureMatch[1]) : '';

    const title = unescapeXmlEntities(getTag('title'));
    const rawLink = getTag('link');
    const link = rawLink ? unescapeXmlEntities(rawLink) : '';
    const rawSize = getTag('size') || getAttr('size');
    const pubDate = getTag('pubDate');
    const seeders = parseInt(getAttr('seeders') || '0', 10) || 0;
    const peers = parseInt(getAttr('peers') || '0', 10) || 0;
    const leechers = peers > seeders ? peers - seeders : 0;
    const rawMagnet = getAttr('magneturl') || (link.startsWith('magnet:') ? link : '');
    const magnetUrl = rawMagnet ? unescapeXmlEntities(rawMagnet) : '';
    const rawDownload = link.startsWith('http') ? link : enclosureUrl;
    const directUrl = rawDownload ? unescapeXmlEntities(rawDownload) : '';

    const category = getAttr('category') || getTag('category');
    const infoHash = getAttr('infohash') || extractInfoHash(magnetUrl);

    let formattedPubDate = '';
    if (pubDate) {
      const d = new Date(pubDate);
      formattedPubDate = !Number.isNaN(d.getTime()) ? d.toISOString() : pubDate;
    }

    const targetDirect = directUrl || magnetUrl || '';
    const downloadUrl = targetDirect
      ? `/api/torrents/download?url=${encodeURIComponent(targetDirect)}&title=${encodeURIComponent(title)}&hash=${encodeURIComponent(infoHash || '')}`
      : '';

    const actualIndexer = getTag('jackettindexer') || indexerName;
    const meta = parseReleaseMetadata(title);

    if (title && (magnetUrl || directUrl)) {
      items.push({
        id: infoHash || `${title}-${seeders}-${rawSize}`,
        title,
        cleanTitle: cleanTorrentTitle(title),
        size: formatBytes(rawSize),
        rawSize: parseInt(rawSize, 10) || 0,
        pubDate: formattedPubDate,
        seeders,
        peers,
        leechers,
        magnetUrl,
        downloadUrl,
        directUrl,
        infoHash,
        category: formatCategory(category),
        indexer: formatIndexerName(actualIndexer),
        resolution: meta.resolution,
        codec: meta.codec,
        source: meta.source,
        hdr: meta.hdr,
        audio: meta.audio,
        isSeasonPack: meta.isSeasonPack,
        health: seeders >= 10 ? 'healthy' : seeders >= 3 ? 'warning' : 'low',
      });
    }
  }

  return items;
}
