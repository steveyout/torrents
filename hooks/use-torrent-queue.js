'use client';

import { useState, useEffect, useCallback } from 'react';

const QUEUE_KEY = 'youplex_torrent_queue';
const WATCHLIST_KEY = 'youplex_watchlist';
const QUEUE_EVENT = 'youplex:queue-updated';
const WATCHLIST_EVENT = 'youplex:watchlist-updated';

function readJson(key, fallback = []) {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : fallback;
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value, eventName) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent(eventName));
  } catch {
    // ignore storage quota errors
  }
}

function getTorrentKey(torrent) {
  return torrent?.infoHash || torrent?.id || torrent?.title || '';
}

export function useTorrentQueue() {
  const [queue, setQueue] = useState([]);
  const [watchlist, setWatchlist] = useState([]);

  useEffect(() => {
    setQueue(readJson(QUEUE_KEY, []));
    setWatchlist(readJson(WATCHLIST_KEY, []));

    const onQueueChange = () => setQueue(readJson(QUEUE_KEY, []));
    const onWatchlistChange = () => setWatchlist(readJson(WATCHLIST_KEY, []));
    const onStorage = (e) => {
      if (e.key === QUEUE_KEY) onQueueChange();
      if (e.key === WATCHLIST_KEY) onWatchlistChange();
    };

    window.addEventListener(QUEUE_EVENT, onQueueChange);
    window.addEventListener(WATCHLIST_EVENT, onWatchlistChange);
    window.addEventListener('storage', onStorage);

    return () => {
      window.removeEventListener(QUEUE_EVENT, onQueueChange);
      window.removeEventListener(WATCHLIST_EVENT, onWatchlistChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const isInQueue = useCallback(
    (torrent) => {
      const key = getTorrentKey(torrent);
      return Boolean(key && queue.some((item) => getTorrentKey(item) === key));
    },
    [queue]
  );

  const addToQueue = useCallback((torrent) => {
    const key = getTorrentKey(torrent);
    if (!key) return;
    const current = readJson(QUEUE_KEY, []);
    if (current.some((item) => getTorrentKey(item) === key)) return;

    const entry = {
      id: key,
      title: torrent.title || 'Unknown Release',
      magnetUrl: torrent.magnetUrl || '',
      infoHash: torrent.infoHash || '',
      size: torrent.size || '',
      seeders: torrent.seeders || 0,
      indexer: torrent.indexer || '',
    };
    const next = [entry, ...current].slice(0, 100);
    setQueue(next);
    writeJson(QUEUE_KEY, next, QUEUE_EVENT);
  }, []);

  const removeFromQueue = useCallback((torrentOrId) => {
    const key = typeof torrentOrId === 'string' ? torrentOrId : getTorrentKey(torrentOrId);
    const current = readJson(QUEUE_KEY, []);
    const next = current.filter((item) => getTorrentKey(item) !== key);
    setQueue(next);
    writeJson(QUEUE_KEY, next, QUEUE_EVENT);
  }, []);

  const toggleQueue = useCallback(
    (torrent) => {
      if (isInQueue(torrent)) {
        removeFromQueue(torrent);
        return false;
      }
      addToQueue(torrent);
      return true;
    },
    [isInQueue, removeFromQueue, addToQueue]
  );

  const clearQueue = useCallback(() => {
    setQueue([]);
    writeJson(QUEUE_KEY, [], QUEUE_EVENT);
  }, []);

  const copyAllMagnets = useCallback(async () => {
    const magnets = queue
      .map((item) => item.magnetUrl || (item.infoHash ? `magnet:?xt=urn:btih:${item.infoHash.toUpperCase()}&dn=${encodeURIComponent(item.title)}` : ''))
      .filter(Boolean);
    if (magnets.length === 0) return { count: 0, copied: false };

    const text = magnets.join('\n');
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return { count: magnets.length, copied: true };
      }
    } catch {
      // fallback below
    }

    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.opacity = '0';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    try {
      document.execCommand('copy');
      return { count: magnets.length, copied: true };
    } finally {
      document.body.removeChild(textArea);
    }
  }, [queue]);

  const isInWatchlist = useCallback(
    (id, type) => watchlist.some((item) => String(item.id) === String(id) && (!type || item.type === type)),
    [watchlist]
  );

  const toggleWatchlist = useCallback((media) => {
    if (!media?.id) return false;
    const type = media.type || (media.first_air_date ? 'tv' : 'movie');
    const current = readJson(WATCHLIST_KEY, []);
    const exists = current.some((item) => String(item.id) === String(media.id) && item.type === type);

    let next;
    if (exists) {
      next = current.filter((item) => !(String(item.id) === String(media.id) && item.type === type));
    } else {
      next = [
        {
          id: media.id,
          type,
          title: media.title || media.name || '',
          poster_path: media.poster_path || '',
          release_date: media.release_date || media.first_air_date || '',
          vote_average: media.vote_average || 0,
        },
        ...current,
      ].slice(0, 100);
    }
    setWatchlist(next);
    writeJson(WATCHLIST_KEY, next, WATCHLIST_EVENT);
    return !exists;
  }, []);

  const clearWatchlist = useCallback(() => {
    setWatchlist([]);
    writeJson(WATCHLIST_KEY, [], WATCHLIST_EVENT);
  }, []);

  return {
    queue,
    addToQueue,
    removeFromQueue,
    toggleQueue,
    isInQueue,
    clearQueue,
    copyAllMagnets,
    watchlist,
    toggleWatchlist,
    isInWatchlist,
    clearWatchlist,
  };
}
