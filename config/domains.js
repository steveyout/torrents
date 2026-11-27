// ----------------------------------------------------------------------
// Multi-domain Brand & SEO Configuration
// Supports: thepiratebay.cyou, torrentgalaxy.monster, and youplex.cc
// ----------------------------------------------------------------------

export const DOMAIN_CONFIGS = {
  thepiratebay: {
    id: 'thepiratebay',
    name: 'The Pirate Bay',
    brand: 'The Pirate Bay',
    shortName: 'TPB',
    domain: 'thepiratebay.cyou',
    baseUrl: 'https://thepiratebay.cyou',
    tagline: "The Galaxy's Most Resilient BitTorrent Site",
    titleDefault: "The Pirate Bay - Download Music, Movies, Games, Software! (TPB)",
    titleTemplate: '%s | The Pirate Bay - thepiratebay.cyou',
    description:
      "Search and download verified torrents & magnet links on The Pirate Bay (thepiratebay.cyou). Top-seeded 4K/1080p Movies, TV Series, PC Games, FLAC Music, Software, and Anime.",
    keywords: [
      'The Pirate Bay',
      'ThePirateBay',
      'TPB',
      'thepiratebay.cyou',
      'Pirate Bay proxy',
      'Pirate Bay mirror',
      'PirateBay unblocked',
      'TPB search',
      'BitTorrent search engine',
      'magnet links',
      'free movies download',
      'download 4K movies',
      'TV shows torrents',
      'PC games torrents',
      'lossless music torrents',
      'verified torrent seeds',
    ],
    priorityIndexers: {
      movies: ['thepiratebay', 'yts', 'limetorrents', 'therarbg', 'torrentgalaxyclone', 'torrentdownload'],
      tv: ['thepiratebay', 'limetorrents', 'therarbg', 'torrentgalaxyclone', 'nyaasi', 'rutor'],
      games: ['thepiratebay', 'limetorrents', 'therarbg', 'torrentgalaxyclone', 'nyaasi'],
      music: ['thepiratebay', 'limetorrents', 'internetarchive', 'torrentproject2'],
      audio: ['thepiratebay', 'internetarchive', 'limetorrents'],
      books: ['thepiratebay', 'internetarchive', 'limetorrents'],
      all: ['thepiratebay', 'yts', 'limetorrents', 'therarbg', 'torrentgalaxyclone', 'nyaasi'],
    },
    footerAbout:
      'The Pirate Bay (thepiratebay.cyou) is the galaxy’s most resilient BitTorrent proxy and search engine, indexing millions of verified torrents and magnet links.',
  },

  torrentgalaxy: {
    id: 'torrentgalaxy',
    name: 'TorrentGalaxy',
    brand: 'TorrentGalaxy',
    shortName: 'TGx',
    domain: 'torrentgalaxy.monster',
    baseUrl: 'https://torrentgalaxy.monster',
    tagline: 'Galaxy of Verified High Quality Releases & Torrents',
    titleDefault: 'TorrentGalaxy - Free Movies, TV Shows, Music & Games Torrents | TGx',
    titleTemplate: '%s | TorrentGalaxy (TGx) - torrentgalaxy.monster',
    description:
      'TorrentGalaxy (TGx) official proxy & magnet search. Download verified 4K UHD & 1080p Movies, TV Series, PC Games, Apps, and FLAC Music with ultra-fast seeds on torrentgalaxy.monster.',
    keywords: [
      'TorrentGalaxy',
      'TGx',
      'torrentgalaxy.monster',
      'torrent galaxy proxy',
      'torrent galaxy unblocked',
      'torrent galaxy mirror',
      'TGx releases',
      'TGx torrents',
      'Galaxy torrents',
      'download 4K movies',
      'TV series torrents',
      'verified magnet links',
      'high speed torrent seeds',
      'YTS',
      '1337x',
      'The Pirate Bay',
    ],
    priorityIndexers: {
      movies: ['torrentgalaxyclone', 'thepiratebay', 'yts', 'limetorrents', 'therarbg', 'torrentdownload'],
      tv: ['torrentgalaxyclone', 'thepiratebay', 'limetorrents', 'therarbg', 'nyaasi', 'rutor'],
      games: ['torrentgalaxyclone', 'thepiratebay', 'limetorrents', 'therarbg', 'nyaasi'],
      music: ['thepiratebay', 'limetorrents', 'internetarchive', 'torrentproject2'],
      audio: ['thepiratebay', 'internetarchive', 'limetorrents'],
      books: ['thepiratebay', 'internetarchive', 'limetorrents'],
      all: ['torrentgalaxyclone', 'thepiratebay', 'yts', 'limetorrents', 'therarbg', 'nyaasi'],
    },
    footerAbout:
      'TorrentGalaxy (torrentgalaxy.monster) provides high-speed access to verified torrent releases and magnet links across movies, television series, games, and music.',
  },

  youplex: {
    id: 'youplex',
    name: 'Youplex',
    brand: 'Youplex',
    shortName: 'Youplex',
    domain: 'youplex.cc',
    baseUrl: 'https://youplex.cc',
    tagline: 'Fast Torrent Search Engine & Magnet Links',
    titleDefault: 'Youplex - Fast Torrent Search Engine & Magnet Links',
    titleTemplate: '%s | Youplex Torrents',
    description:
      'Search and download verified torrents & magnet links across major torrent sites: The Pirate Bay (TPB), TorrentGalaxy, 1337x, YTS, LimeTorrents, and RARBG. Fast, high-speed seeds for 4K/1080p Movies, TV Series, PC Games, FLAC Music, and Books.',
    keywords: [
      'The Pirate Bay',
      'TorrentGalaxy',
      '1337x',
      'YTS',
      'LimeTorrents',
      'RARBG',
      'Torrents search',
      'Magnet links',
      'Free Movies Download',
      'Download 4K Movies',
      'TV Series Magnet Links',
      'PC Games Torrents',
      'FLAC Music Torrents',
      'Audiobook Torrents',
      'Verified Torrent Seeds',
    ],
    priorityIndexers: {
      movies: ['yts', 'thepiratebay', 'torrentgalaxyclone', 'limetorrents', 'therarbg', 'torrentdownload'],
      tv: ['thepiratebay', 'torrentgalaxyclone', 'limetorrents', 'therarbg', 'nyaasi', 'rutor'],
      games: ['thepiratebay', 'limetorrents', 'torrentgalaxyclone', 'therarbg', 'nyaasi'],
      music: ['thepiratebay', 'limetorrents', 'internetarchive', 'torrentproject2'],
      audio: ['thepiratebay', 'internetarchive', 'limetorrents'],
      books: ['thepiratebay', 'internetarchive', 'limetorrents'],
      all: ['yts', 'thepiratebay', 'torrentgalaxyclone', 'limetorrents', 'therarbg', 'nyaasi'],
    },
    footerAbout:
      'Youplex (youplex.cc) is a next-generation torrent discovery engine that aggregates verified magnet links from top worldwide indexers.',
  },
};

/**
 * Normalizes host header string into a matched domain configuration.
 * Handles ports (:3000), www prefixes, and fallback domains.
 */
export function getDomainConfig(hostOrUrl = '') {
  let host = String(hostOrUrl || '').trim().toLowerCase();

  // Strip protocol if a full URL was passed
  if (host.startsWith('http://') || host.startsWith('https://')) {
    try {
      host = new URL(host).host;
    } catch {
      host = host.replace(/^https?:\/\//, '');
    }
  }

  // Strip port (e.g., localhost:3000, domain.com:443)
  host = host.split(':')[0];

  // Strip leading www.
  if (host.startsWith('www.')) {
    host = host.slice(4);
  }

  // Match domain by keyword / hostname
  if (host.includes('thepiratebay') || host.includes('piratebay')) {
    return DOMAIN_CONFIGS.thepiratebay;
  }

  if (host.includes('torrentgalaxy') || host.includes('tgx')) {
    return DOMAIN_CONFIGS.torrentgalaxy;
  }

  // Fallback to Youplex default
  return DOMAIN_CONFIGS.youplex;
}
