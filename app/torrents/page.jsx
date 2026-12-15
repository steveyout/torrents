'use client';

import { Suspense, useState, useEffect, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Iconify } from '@/components/iconify';
import { TorrentTable } from '@/components/torrents';
import { AdPair } from '@/components/ads';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import Typography from '@mui/material/Typography';

const CATEGORIES = [
  { id: 'all', label: 'All Torrents', icon: 'solar:widget-2-bold' },
  { id: 'movies', label: 'Movies', icon: 'solar:clapperboard-play-bold' },
  { id: 'tv', label: 'TV Shows', icon: 'solar:tv-bold' },
  { id: 'games', label: 'Games', icon: 'solar:gamepad-bold' },
  { id: 'music', label: 'Music', icon: 'solar:music-note-bold' },
  { id: 'audio', label: 'Audio', icon: 'solar:headphones-round-sound-bold' },
  { id: 'books', label: 'Books', icon: 'solar:book-bookmark-bold' },
];

const WORKING_INDEXERS = [
  { id: 'thepiratebay', label: 'TPB' },
  { id: 'torrentgalaxyclone', label: 'TorrentGalaxy' },
  { id: 'yts', label: 'YTS' },
  { id: 'limetorrents', label: 'LimeTorrents' },
  { id: 'therarbg', label: 'RARBG' },
  { id: 'nyaasi', label: 'Nyaa' },
  { id: 'torrentdownload', label: 'TorrentDownload' },
  { id: 'internetarchive', label: 'Internet Archive' },
  { id: 'rutor', label: 'RuTor' },
  { id: 'torrentproject2', label: 'TorrentProject2' },
];

function TorrentsExplorerContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  const initialCat = searchParams.get('cat') || searchParams.get('category') || 'all';
  const initialIndexers = (searchParams.get('indexers') || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const [category, setCategory] = useState(initialCat);
  const [query, setQuery] = useState(initialQ);
  const [submittedQuery, setSubmittedQuery] = useState(initialQ);
  const [selectedIndexers, setSelectedIndexers] = useState(initialIndexers);
  const [torrents, setTorrents] = useState([]);
  const [indexerStats, setIndexerStats] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const syncUrlParams = useCallback(
    (cat, q, idxList) => {
      const params = new URLSearchParams();
      if (cat && cat !== 'all') params.set('category', cat);
      if (q && q.trim()) params.set('q', q.trim());
      if (idxList && idxList.length > 0) params.set('indexers', idxList.join(','));
      const qs = params.toString();
      router.replace(qs ? `/torrents?${qs}` : '/torrents', { scroll: false });
    },
    [router]
  );

  const fetchTorrents = useCallback(async (cat, q, idxList) => {
    setIsLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (cat && cat !== 'all') params.set('category', cat);
      if (q && q.trim()) params.set('q', q.trim());
      if (idxList && idxList.length > 0) params.set('indexers', idxList.join(','));
      params.set('limit', '50');

      const res = await fetch(`/api/torrents?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to retrieve torrents');
      const data = await res.json();
      setTorrents(data.torrents || []);
      setIndexerStats(Array.isArray(data.indexerStats) ? data.indexerStats : []);
    } catch (err) {
      setError(err.message || 'Error fetching torrents');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Single effect triggers fetch + URL sync whenever category, submittedQuery, or selectedIndexers changes
  useEffect(() => {
    syncUrlParams(category, submittedQuery, selectedIndexers);
    fetchTorrents(category, submittedQuery, selectedIndexers);
  }, [category, submittedQuery, selectedIndexers, syncUrlParams, fetchTorrents]);

  const handleSearchSubmit = (e) => {
    if (e) e.preventDefault();
    if (query === submittedQuery) {
      fetchTorrents(category, query, selectedIndexers);
    } else {
      setSubmittedQuery(query);
    }
  };

  const handleToggleIndexer = (idxId) => {
    setSelectedIndexers((prev) =>
      prev.includes(idxId) ? prev.filter((item) => item !== idxId) : [...prev, idxId]
    );
  };

  return (
    <Container maxWidth="xl" sx={{ py: 5 }}>
      {/* Header */}
      <Stack spacing={1.5} sx={{ mb: 4 }}>
        <Stack direction="row" alignItems="center" spacing={1.5}>
          <Iconify icon="solar:download-square-bold-duotone" width={36} sx={{ color: 'primary.main' }} />
          <Typography variant="h3" fontWeight={800}>
            Torrent Explorer
          </Typography>
        </Stack>
        <Typography variant="body1" sx={{ color: 'text.secondary', maxWidth: 700 }}>
          Search millions of verified torrents across healthy indexers. Filter by category, pick specific indexers, inspect seeders, and copy magnet links instantly.
        </Typography>
      </Stack>

      {/* Category Selection Chips */}
      <Stack direction="row" spacing={1} sx={{ mb: 2, overflowX: 'auto', pb: 1, scrollbarWidth: 'none' }}>
        {CATEGORIES.map((cat) => {
          const isSelected = category === cat.id;
          return (
            <Chip
              key={cat.id}
              icon={<Iconify icon={cat.icon} width={18} />}
              label={cat.label}
              color={isSelected ? 'primary' : 'default'}
              variant={isSelected ? 'filled' : 'outlined'}
              onClick={() => setCategory(cat.id)}
              sx={{
                fontWeight: 700,
                fontSize: '0.85rem',
                py: 2,
                px: 0.5,
                borderRadius: 2,
                cursor: 'pointer',
              }}
            />
          );
        })}
      </Stack>

      {/* Indexer Selection Chips */}
      <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 3 }}>
        <Typography variant="caption" fontWeight={700} color="text.secondary" sx={{ mr: 0.5 }}>
          Indexers:
        </Typography>
        <Chip
          label="All (Auto)"
          size="small"
          color={selectedIndexers.length === 0 ? 'primary' : 'default'}
          variant={selectedIndexers.length === 0 ? 'filled' : 'outlined'}
          onClick={() => setSelectedIndexers([])}
          sx={{ fontWeight: 600, cursor: 'pointer' }}
        />
        {WORKING_INDEXERS.map((idx) => {
          const active = selectedIndexers.includes(idx.id);
          return (
            <Chip
              key={idx.id}
              label={idx.label}
              size="small"
              color={active ? 'primary' : 'default'}
              variant={active ? 'filled' : 'outlined'}
              onClick={() => handleToggleIndexer(idx.id)}
              sx={{ fontWeight: 600, cursor: 'pointer' }}
            />
          );
        })}
      </Stack>

      {/* Search Bar */}
      <Box component="form" onSubmit={handleSearchSubmit} sx={{ mb: 3 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          <TextField
            fullWidth
            placeholder={`Search ${category === 'all' ? 'torrents' : category}... (e.g. title, 1080p, 4k)`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Iconify icon="solar:magnifer-bold" width={22} sx={{ color: 'text.disabled' }} />
                </InputAdornment>
              ),
            }}
            sx={{
              '& .MuiOutlinedInput-root': {
                borderRadius: 2,
                bgcolor: 'background.paper',
              },
            }}
          />
          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={isLoading}
            startIcon={<Iconify icon="solar:magnifer-bold" width={20} />}
            sx={{
              px: 4,
              borderRadius: 2,
              fontWeight: 700,
              minWidth: { sm: 140 },
            }}
          >
            Search
          </Button>
        </Stack>
      </Box>

      {/* Indexer Status Strip */}
      {indexerStats.length > 0 && !isLoading && (
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 3 }}>
          <Typography variant="caption" fontWeight={700} color="text.secondary">
            Indexer Status:
          </Typography>
          {indexerStats.map((stat) => (
            <Chip
              key={stat.indexer}
              size="small"
              variant="soft"
              color={stat.ok ? (stat.count > 0 ? 'success' : 'default') : 'error'}
              label={`${stat.indexer}: ${stat.ok ? `${stat.count} (${stat.latencyMs}ms)` : 'timeout'}`}
              sx={{ fontSize: '0.72rem', fontWeight: 600 }}
            />
          ))}
        </Stack>
      )}

      {/* Ad Placement */}
      <AdPair sx={{ my: 3 }} />

      {/* Results Table */}
      <TorrentTable
        torrents={torrents}
        title={
          submittedQuery
            ? `Results for "${submittedQuery}" in ${category.toUpperCase()}`
            : `Popular in ${category.toUpperCase()}`
        }
        isLoading={isLoading}
        error={error}
      />
    </Container>
  );
}

export default function TorrentsPage() {
  return (
    <Suspense fallback={null}>
      <TorrentsExplorerContent />
    </Suspense>
  );
}
