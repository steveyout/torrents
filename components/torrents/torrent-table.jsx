'use client';

import { useState, useMemo, useEffect } from 'react';
import { fDate, fAge } from '@/utils/format-time';
import { fData } from '@/utils/format-number';
import { Iconify } from '@/components/iconify';
import { trackDownload } from '@/utils/gtag';
import { parseReleaseMetadata } from '@/utils/torznab-parser';
import { useTorrentQueue } from '@/hooks/use-torrent-queue';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Card from '@mui/material/Card';
import Table from '@mui/material/Table';
import Alert from '@mui/material/Alert';
import Stack from '@mui/material/Stack';
import Paper from '@mui/material/Paper';
import Button from '@mui/material/Button';
import Collapse from '@mui/material/Collapse';
import Tooltip from '@mui/material/Tooltip';
import TableRow from '@mui/material/TableRow';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import IconButton from '@mui/material/IconButton';
import TableSortLabel from '@mui/material/TableSortLabel';
import TableContainer from '@mui/material/TableContainer';
import InputAdornment from '@mui/material/InputAdornment';
import TablePagination from '@mui/material/TablePagination';
import CircularProgress from '@mui/material/CircularProgress';
import { alpha } from '@mui/material/styles';

// ----------------------------------------------------------------------

const QUICK_FILTER_CHIPS = [
  { id: 'all', label: 'All' },
  { id: '4k', label: '4K' },
  { id: '1080p', label: '1080p' },
  { id: '720p', label: '720p' },
  { id: 'x265', label: 'x265' },
  { id: 'healthy', label: 'Healthy (10+)' },
];

function descendingComparator(a, b, property) {
  if (property === 'rawSize' || property === 'seeders' || property === 'leechers') {
    const numA = Number(a[property]) || 0;
    const numB = Number(b[property]) || 0;
    return numB - numA;
  }

  if (property === 'pubDate') {
    const timeA = a.pubDate ? new Date(a.pubDate).getTime() : 0;
    const timeB = b.pubDate ? new Date(b.pubDate).getTime() : 0;
    return timeB - timeA;
  }

  if (property === 'indexer') {
    const strA = (a.indexer || a.tracker || '').toLowerCase();
    const strB = (b.indexer || b.tracker || '').toLowerCase();
    return strB.localeCompare(strA);
  }

  const strA = (a[property] || a.title || '').toString().toLowerCase();
  const strB = (b[property] || b.title || '').toString().toLowerCase();
  return strB.localeCompare(strA);
}

function getComparator(order, property) {
  return order === 'desc'
    ? (a, b) => descendingComparator(a, b, property)
    : (a, b) => -descendingComparator(a, b, property);
}

function scoreRelease(t) {
  const seeds = Number(t.seeders) || 0;
  const leechers = Math.max(Number(t.leechers) || 0, 1);
  const ratioBonus = Math.min(seeds / leechers, 10) * 5;
  const sizeBonus = t.rawSize > 200 * 1024 * 1024 && t.rawSize < 35 * 1024 ** 3 ? 10 : 0;
  return seeds + ratioBonus + sizeBonus;
}

// ----------------------------------------------------------------------

export function TorrentTable({
  torrents = [],
  title = '',
  isLoading = false,
  error = null,
  defaultRowsPerPage = 10,
}) {
  const [copiedId, setCopiedId] = useState(null);
  const [loadingActionId, setLoadingActionId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // Sorting state (default: seeders desc)
  const [order, setOrder] = useState('desc');
  const [orderBy, setOrderBy] = useState('seeders');

  // Pagination state
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(defaultRowsPerPage);

  // Quick chip & text filter
  const [quickFilter, setQuickFilter] = useState('all');
  const [filterQuery, setFilterQuery] = useState('');
  const [queueOpen, setQueueOpen] = useState(false);

  const { queue, toggleQueue, isInQueue, removeFromQueue, clearQueue, copyAllMagnets } = useTorrentQueue();

  // Enrich items with parsed metadata once
  const enrichedTorrents = useMemo(
    () =>
      torrents.map((item) => {
        const parsed = parseReleaseMetadata(item.title || '');
        return {
          ...item,
          resolution: item.resolution && item.resolution !== 'HD' ? item.resolution : parsed.resolution,
          codec: item.codec ?? parsed.codec,
          source: item.source ?? parsed.source,
          hdr: item.hdr ?? parsed.hdr,
          audio: item.audio ?? parsed.audio,
          isSeasonPack: item.isSeasonPack ?? parsed.isSeasonPack,
        };
      }),
    [torrents]
  );

  // Reset page when torrents dataset or filter changes
  useEffect(() => {
    setPage(0);
  }, [torrents, filterQuery, quickFilter]);

  const handleRequestSort = (property) => {
    const isAsc = orderBy === property && order === 'asc';
    setOrder(isAsc ? 'desc' : 'asc');
    setOrderBy(property);
  };

  const handleChangePage = (event, newPage) => {
    setPage(newPage);
  };

  const handleChangeRowsPerPage = (event) => {
    setRowsPerPage(parseInt(event.target.value, 10));
    setPage(0);
  };

  // Pick Best Releases (top healthy 1080p and/or 4K)
  const bestReleases = useMemo(() => {
    if (!enrichedTorrents.length) return [];
    const healthyPool = enrichedTorrents.filter((t) => (t.seeders || 0) >= 3);
    const pool = healthyPool.length > 0 ? healthyPool : enrichedTorrents;

    const best1080 = [...pool]
      .filter((t) => (t.resolution || '').toLowerCase() === '1080p')
      .sort((a, b) => scoreRelease(b) - scoreRelease(a))[0];

    const best4k = [...pool]
      .filter((t) => (t.resolution || '').toLowerCase().includes('4k'))
      .sort((a, b) => scoreRelease(b) - scoreRelease(a))[0];

    const picks = [];
    if (best1080) picks.push({ label: 'Best 1080p', torrent: best1080 });
    if (best4k) picks.push({ label: 'Best 4K UHD', torrent: best4k });

    if (picks.length === 0) {
      const topOverall = [...pool].sort((a, b) => scoreRelease(b) - scoreRelease(a))[0];
      if (topOverall) picks.push({ label: 'Top Seeded', torrent: topOverall });
    }
    return picks;
  }, [enrichedTorrents]);

  // Filtered and sorted data
  const filteredTorrents = useMemo(() => {
    let list = enrichedTorrents;

    if (quickFilter !== 'all') {
      list = list.filter((item) => {
        const res = (item.resolution || '').toLowerCase();
        const codec = (item.codec || '').toLowerCase();
        if (quickFilter === '4k') return res.includes('4k') || res.includes('2160');
        if (quickFilter === '1080p') return res.includes('1080');
        if (quickFilter === '720p') return res.includes('720');
        if (quickFilter === 'x265') return codec === 'x265';
        if (quickFilter === 'healthy') return (item.seeders || 0) >= 10;
        return true;
      });
    }

    if (filterQuery.trim()) {
      const q = filterQuery.toLowerCase().trim();
      list = list.filter((item) => {
        const matchTitle = (item.title || '').toLowerCase().includes(q);
        const matchIndexer = (item.indexer || item.tracker || '').toLowerCase().includes(q);
        const matchRes = (item.resolution || '').toLowerCase().includes(q);
        const matchCodec = (item.codec || '').toLowerCase().includes(q);
        const matchSource = (item.source || '').toLowerCase().includes(q);
        return matchTitle || matchIndexer || matchRes || matchCodec || matchSource;
      });
    }

    return list;
  }, [enrichedTorrents, quickFilter, filterQuery]);

  const sortedTorrents = useMemo(
    () => [...filteredTorrents].sort(getComparator(order, orderBy)),
    [filteredTorrents, order, orderBy]
  );

  const paginatedTorrents = useMemo(
    () => sortedTorrents.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
    [sortedTorrents, page, rowsPerPage]
  );

  // Helper to copy text to clipboard with fallback
  const copyToClipboard = async (text) => {
    if (!text) return false;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback method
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
      return true;
    } finally {
      document.body.removeChild(textArea);
    }
  };

  // Resolve and copy magnet URI
  const handleCopyMagnet = async (torrent) => {
    const id = torrent.id || torrent.title;
    setLoadingActionId(id);

    try {
      if (torrent.magnetUrl) {
        await copyToClipboard(torrent.magnetUrl);
        trackDownload(torrent, 'magnet');
        setCopiedId(id);
        setFeedback({ severity: 'success', message: 'Magnet URI copied to clipboard!' });
        setTimeout(() => setCopiedId(null), 2500);
        return;
      }

      const targetUrl = torrent.directUrl || torrent.downloadUrl;
      if (targetUrl) {
        const res = await fetch(
          `/api/torrents/download?format=json&url=${encodeURIComponent(targetUrl)}&title=${encodeURIComponent(torrent.title)}`,
          { headers: { Accept: 'application/json' } }
        );
        const data = await res.json();
        if (data.magnetUrl) {
          torrent.magnetUrl = data.magnetUrl;
          await copyToClipboard(data.magnetUrl);
          trackDownload(torrent, 'magnet');
          setCopiedId(id);
          setFeedback({ severity: 'success', message: 'Magnet URI resolved & copied to clipboard!' });
          setTimeout(() => setCopiedId(null), 2500);
          return;
        }
      }

      setFeedback({ severity: 'warning', message: 'No magnet URI available for this release.' });
    } catch {
      setFeedback({ severity: 'error', message: 'Could not resolve magnet link.' });
    } finally {
      setLoadingActionId(null);
    }
  };

  // Open magnet directly in the user's desktop torrent client
  const handleOpenClient = async (torrent) => {
    const id = torrent.id || torrent.title;
    setLoadingActionId(id);

    try {
      if (torrent.magnetUrl) {
        window.location.href = torrent.magnetUrl;
        trackDownload(torrent, 'client');
        setFeedback({ severity: 'info', message: 'Launching torrent client...' });
        return;
      }

      const targetUrl = torrent.directUrl || torrent.downloadUrl;
      if (targetUrl) {
        const res = await fetch(
          `/api/torrents/download?format=json&url=${encodeURIComponent(targetUrl)}&title=${encodeURIComponent(torrent.title)}`,
          { headers: { Accept: 'application/json' } }
        );
        const data = await res.json();
        if (data.magnetUrl) {
          torrent.magnetUrl = data.magnetUrl;
          window.location.href = data.magnetUrl;
          trackDownload(torrent, 'client');
          setFeedback({ severity: 'info', message: 'Launching torrent client...' });
          return;
        }
      }

      setFeedback({ severity: 'warning', message: 'Could not open client for this release.' });
    } catch {
      setFeedback({ severity: 'error', message: 'Failed to launch torrent client.' });
    } finally {
      setLoadingActionId(null);
    }
  };

  // Download the actual .torrent file directly to the browser (with magnet fallback if uncached)
  const handleDownload = async (torrent) => {
    const id = torrent.id || torrent.title;
    setLoadingActionId(id);

    try {
      const targetUrl = torrent.directUrl || torrent.downloadUrl || torrent.magnetUrl || '';
      const infoHash = torrent.infoHash || '';

      const downloadApiUrl = `/api/torrents/download?url=${encodeURIComponent(targetUrl)}&title=${encodeURIComponent(torrent.title)}&hash=${encodeURIComponent(infoHash)}`;

      const res = await fetch(downloadApiUrl, {
        headers: {
          Accept: 'application/x-bittorrent, application/octet-stream, */*',
        },
      });

      if (!res.ok) {
        const errorJson = await res.json().catch(() => null);
        if (res.status === 404 && errorJson?.fallbackMagnet) {
          torrent.magnetUrl = torrent.magnetUrl || errorJson.fallbackMagnet;
          await copyToClipboard(errorJson.fallbackMagnet);
          trackDownload(torrent, 'magnet');
          setCopiedId(id);
          setTimeout(() => setCopiedId(null), 2500);
          setFeedback({
            severity: 'info',
            message: 'No .torrent file cached for this release — magnet link copied instead! You can also click Launch Client.',
          });
          return;
        }
        throw new Error(errorJson?.error || `Download failed with status ${res.status}`);
      }

      const blob = await res.blob();
      if (!blob || blob.size === 0) {
        throw new Error('Received empty torrent file.');
      }

      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = blobUrl;
      const cleanName = (torrent.title || 'torrent').replace(/[\\/:*?"<>|]/g, '').trim() || 'download';
      a.download = `${cleanName}.torrent`;
      document.body.appendChild(a);
      a.click();
      trackDownload(torrent, 'file');
      window.URL.revokeObjectURL(blobUrl);
      document.body.removeChild(a);

      setFeedback({ severity: 'success', message: `Downloaded "${cleanName}.torrent" to browser!` });
    } catch (err) {
      console.error('Download error:', err);
      setFeedback({ severity: 'error', message: err.message || 'Failed to download .torrent file.' });
    } finally {
      setLoadingActionId(null);
    }
  };

  const handleToggleQueue = (torrent) => {
    const added = toggleQueue(torrent);
    setFeedback({
      severity: added ? 'success' : 'info',
      message: added ? 'Added release to your Magnet Queue.' : 'Removed release from your Magnet Queue.',
    });
  };

  const handleCopyAllQueued = async () => {
    const res = await copyAllMagnets();
    if (res.copied && res.count > 0) {
      setFeedback({ severity: 'success', message: `Copied ${res.count} magnet link(s) from queue!` });
    } else {
      setFeedback({ severity: 'warning', message: 'No magnet links available in your queue.' });
    }
  };

  return (
    <Card sx={{ width: '100%', overflow: 'hidden' }}>
      {feedback && (
        <Alert
          severity={feedback.severity}
          onClose={() => setFeedback(null)}
          sx={{ mb: 2, mx: 2, mt: 2 }}
        >
          {feedback.message}
        </Alert>
      )}

      {error && (
        <Alert severity="error" sx={{ m: 2 }}>
          {error}
        </Alert>
      )}

      {/* Saved Magnet Queue Bar */}
      {queue.length > 0 && (
        <Box
          sx={{
            px: 2,
            py: 1.25,
            bgcolor: (theme) => alpha(theme.palette.primary.main, 0.08),
            borderBottom: (theme) => `1px solid ${theme.vars.palette.divider}`,
          }}
        >
          <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1}>
            <Stack direction="row" alignItems="center" spacing={1}>
              <Iconify icon="solar:bookmark-bold-duotone" width={18} sx={{ color: 'primary.main' }} />
              <Typography variant="subtitle2" fontWeight={700}>
                Magnet Queue ({queue.length})
              </Typography>
              <Button size="small" variant="text" onClick={() => setQueueOpen((prev) => !prev)}>
                {queueOpen ? 'Hide' : 'Show'}
              </Button>
            </Stack>

            <Stack direction="row" spacing={1}>
              <Button
                size="small"
                variant="contained"
                color="primary"
                startIcon={<Iconify icon="solar:copy-bold" width={15} />}
                onClick={handleCopyAllQueued}
                sx={{ textTransform: 'none', fontWeight: 700 }}
              >
                Copy All Magnets
              </Button>
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                onClick={clearQueue}
                sx={{ textTransform: 'none' }}
              >
                Clear
              </Button>
            </Stack>
          </Stack>

          <Collapse in={queueOpen}>
            <Stack spacing={0.75} sx={{ mt: 1.25, maxHeight: 180, overflowY: 'auto' }}>
              {queue.map((item) => (
                <Stack
                  key={item.id}
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  spacing={1}
                  sx={{
                    px: 1.25,
                    py: 0.75,
                    borderRadius: 1,
                    bgcolor: 'background.paper',
                    border: (theme) => `1px solid ${theme.vars.palette.divider}`,
                  }}
                >
                  <Typography variant="caption" fontWeight={600} noWrap sx={{ flex: 1 }}>
                    {item.title}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                    {item.size} · {item.seeders} seeds
                  </Typography>
                  <IconButton size="small" onClick={() => removeFromQueue(item.id)}>
                    <Iconify icon="solar:close-circle-bold" width={16} />
                  </IconButton>
                </Stack>
              ))}
            </Stack>
          </Collapse>
        </Box>
      )}

      {/* Best Release Recommendation Bar */}
      {!isLoading && bestReleases.length > 0 && (
        <Box
          sx={{
            px: 2,
            py: 1.5,
            bgcolor: (theme) => alpha(theme.palette.success.main, 0.06),
            borderBottom: (theme) => `1px solid ${theme.vars.palette.divider}`,
          }}
        >
          <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
            <Iconify icon="solar:medal-star-bold-duotone" width={18} sx={{ color: 'success.main' }} />
            <Typography variant="caption" fontWeight={800} sx={{ textTransform: 'uppercase', letterSpacing: 0.5, color: 'success.main' }}>
              Recommended Releases
            </Typography>
          </Stack>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
            {bestReleases.map(({ label, torrent }) => (
              <Paper
                key={label}
                variant="outlined"
                sx={{
                  flex: 1,
                  p: 1.25,
                  borderRadius: 1.5,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1.5,
                }}
              >
                <Box sx={{ minWidth: 0, flex: 1 }}>
                  <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.25 }}>
                    <Chip label={label} size="small" color="success" variant="soft" sx={{ fontWeight: 700, height: 20, fontSize: '0.7rem' }} />
                    <Typography variant="caption" fontWeight={700} color="text.secondary">
                      {torrent.size || (torrent.rawSize ? fData(torrent.rawSize) : 'Unknown')} · {torrent.seeders || 0} seeds
                    </Typography>
                  </Stack>
                  <Typography variant="caption" fontWeight={600} noWrap sx={{ display: 'block' }}>
                    {torrent.title}
                  </Typography>
                </Box>
                <Stack direction="row" spacing={0.5} sx={{ flexShrink: 0 }}>
                  <Tooltip title="Copy Magnet">
                    <IconButton size="small" onClick={() => handleCopyMagnet(torrent)}>
                      <Iconify icon="solar:magnet-bold-duotone" width={18} />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Launch Client">
                    <IconButton size="small" color="info" onClick={() => handleOpenClient(torrent)}>
                      <Iconify icon="solar:plain-bold-duotone" width={18} />
                    </IconButton>
                  </Tooltip>
                  <Button
                    size="small"
                    variant="contained"
                    color="success"
                    onClick={() => handleDownload(torrent)}
                    sx={{ textTransform: 'none', fontWeight: 700, px: 1.25, py: 0.25 }}
                  >
                    Get
                  </Button>
                </Stack>
              </Paper>
            ))}
          </Stack>
        </Box>
      )}

      {/* Table Toolbar */}
      {(title || enrichedTorrents.length > 0) && (
        <Box
          sx={{
            p: 2,
            display: 'flex',
            flexDirection: 'column',
            gap: 1.5,
            borderBottom: (theme) => `1px solid ${theme.vars.palette.divider}`,
          }}
        >
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1.5,
            }}
          >
            <Stack direction="row" spacing={1} alignItems="center">
              {title && (
                <Typography variant="subtitle1" fontWeight={700}>
                  {title}
                </Typography>
              )}
              <Chip
                label={`${filteredTorrents.length} ${filteredTorrents.length === 1 ? 'release' : 'releases'}`}
                size="small"
                color="primary"
                variant="soft"
                sx={{ fontWeight: 600, fontSize: '0.75rem' }}
              />
            </Stack>

            {enrichedTorrents.length > 3 && (
              <TextField
                size="small"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Filter releases (e.g. 1080p, 4K, repack)..."
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <Iconify icon="solar:magnifer-linear" width={18} sx={{ color: 'text.disabled' }} />
                    </InputAdornment>
                  ),
                  endAdornment: filterQuery ? (
                    <InputAdornment position="end">
                      <IconButton size="small" onClick={() => setFilterQuery('')} edge="end">
                        <Iconify icon="solar:close-circle-bold" width={16} sx={{ color: 'text.disabled' }} />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                }}
                sx={{ width: { xs: 1, sm: 280 } }}
              />
            )}
          </Box>

          {/* Quick Release Filter Chips */}
          {enrichedTorrents.length > 0 && (
            <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
              {QUICK_FILTER_CHIPS.map((chip) => {
                const active = quickFilter === chip.id;
                return (
                  <Chip
                    key={chip.id}
                    label={chip.label}
                    size="small"
                    color={active ? 'primary' : 'default'}
                    variant={active ? 'filled' : 'outlined'}
                    onClick={() => setQuickFilter(chip.id)}
                    sx={{ fontWeight: 600, fontSize: '0.75rem', cursor: 'pointer' }}
                  />
                );
              })}
            </Stack>
          )}
        </Box>
      )}

      <TableContainer component={Paper} elevation={0}>
        <Table sx={{ minWidth: 650 }} size="medium">
          <TableHead>
            <TableRow>
              {/* Title / Release */}
              <TableCell sortDirection={orderBy === 'title' ? order : false}>
                <TableSortLabel
                  active={orderBy === 'title'}
                  direction={orderBy === 'title' ? order : 'asc'}
                  onClick={() => handleRequestSort('title')}
                >
                  Title / Release
                </TableSortLabel>
              </TableCell>

              {/* Size */}
              <TableCell align="center" sortDirection={orderBy === 'rawSize' ? order : false}>
                <TableSortLabel
                  active={orderBy === 'rawSize'}
                  direction={orderBy === 'rawSize' ? order : 'desc'}
                  onClick={() => handleRequestSort('rawSize')}
                >
                  Size
                </TableSortLabel>
              </TableCell>

              {/* Seeders */}
              <TableCell align="center" sortDirection={orderBy === 'seeders' ? order : false}>
                <TableSortLabel
                  active={orderBy === 'seeders'}
                  direction={orderBy === 'seeders' ? order : 'desc'}
                  onClick={() => handleRequestSort('seeders')}
                >
                  Seeders
                </TableSortLabel>
              </TableCell>

              {/* Leechers */}
              <TableCell align="center" sortDirection={orderBy === 'leechers' ? order : false}>
                <TableSortLabel
                  active={orderBy === 'leechers'}
                  direction={orderBy === 'leechers' ? order : 'desc'}
                  onClick={() => handleRequestSort('leechers')}
                >
                  Leechers
                </TableSortLabel>
              </TableCell>

              {/* Source / Indexer */}
              <TableCell align="center" sortDirection={orderBy === 'indexer' ? order : false}>
                <TableSortLabel
                  active={orderBy === 'indexer'}
                  direction={orderBy === 'indexer' ? order : 'asc'}
                  onClick={() => handleRequestSort('indexer')}
                >
                  Source
                </TableSortLabel>
              </TableCell>

              {/* Age */}
              <TableCell align="center" sortDirection={orderBy === 'pubDate' ? order : false}>
                <TableSortLabel
                  active={orderBy === 'pubDate'}
                  direction={orderBy === 'pubDate' ? order : 'desc'}
                  onClick={() => handleRequestSort('pubDate')}
                >
                  Age
                </TableSortLabel>
              </TableCell>

              {/* Actions */}
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>

          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={7} align="center" sx={{ py: 6 }}>
                  <CircularProgress size={32} />
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                    Searching indexers across Jackett...
                  </Typography>
                </TableCell>
              </TableRow>
            ) : enrichedTorrents.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} align="center" sx={{ py: 6 }}>
                  <Iconify icon="solar:sad-circle-bold" width={48} sx={{ color: 'text.disabled', mb: 1 }} />
                  <Typography variant="subtitle1" color="text.secondary">
                    No torrents found
                  </Typography>
                  <Typography variant="body2" color="text.disabled">
                    Try refining your search query or check Jackett indexer status.
                  </Typography>
                </TableCell>
              </TableRow>
            ) : filteredTorrents.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} align="center" sx={{ py: 6 }}>
                  <Iconify icon="solar:magnifer-linear" width={48} sx={{ color: 'text.disabled', mb: 1 }} />
                  <Typography variant="subtitle1" color="text.secondary">
                    No releases matching your active filters
                  </Typography>
                  <Button
                    size="small"
                    variant="soft"
                    sx={{ mt: 1.5 }}
                    onClick={() => {
                      setFilterQuery('');
                      setQuickFilter('all');
                    }}
                  >
                    Clear Filters
                  </Button>
                </TableCell>
              </TableRow>
            ) : (
              paginatedTorrents.map((torrent, idx) => {
                const isWorking = loadingActionId === (torrent.id || torrent.title);
                const isCopied = copiedId === (torrent.id || torrent.title);
                const queued = isInQueue(torrent);

                const badges = [
                  torrent.resolution && torrent.resolution !== 'SD' ? { label: torrent.resolution, color: 'primary' } : null,
                  torrent.source ? { label: torrent.source, color: 'default' } : null,
                  torrent.codec ? { label: torrent.codec, color: 'info' } : null,
                  torrent.hdr ? { label: torrent.hdr, color: 'warning' } : null,
                  torrent.audio ? { label: torrent.audio, color: 'secondary' } : null,
                  torrent.isSeasonPack ? { label: 'Season Pack', color: 'success' } : null,
                ].filter(Boolean);

                return (
                  <TableRow
                    key={torrent.id || idx}
                    hover
                    sx={{
                      '&:last-child td, &:last-child th': { border: 0 },
                      transition: 'background-color 0.2s',
                    }}
                  >
                    <TableCell component="th" scope="row" sx={{ maxWidth: 400 }}>
                      <Typography
                        variant="body2"
                        fontWeight={600}
                        sx={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          wordBreak: 'break-all',
                        }}
                      >
                        {torrent.title}
                      </Typography>

                      {badges.length > 0 && (
                        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 0.75 }}>
                          {badges.map((b) => (
                            <Chip
                              key={b.label}
                              label={b.label}
                              size="small"
                              color={b.color}
                              variant="soft"
                              sx={{ height: 20, fontSize: '0.68rem', fontWeight: 700 }}
                            />
                          ))}
                        </Stack>
                      )}
                    </TableCell>

                    <TableCell align="center">
                      <Typography variant="caption" sx={{ fontWeight: 600 }}>
                        {torrent.size || (torrent.rawSize ? fData(torrent.rawSize) : 'Unknown')}
                      </Typography>
                    </TableCell>

                    <TableCell align="center">
                      <Tooltip title={`${torrent.seeders || 0} seeders (uploading)`} arrow placement="top">
                        <Chip
                          icon={<Iconify icon="solar:arrow-up-bold" width={11} />}
                          label={torrent.seeders || 0}
                          size="small"
                          color={torrent.seeders > 10 ? 'success' : torrent.seeders > 0 ? 'warning' : 'default'}
                          variant={torrent.seeders > 0 ? 'filled' : 'outlined'}
                          sx={{ fontWeight: 700, minWidth: 46 }}
                        />
                      </Tooltip>
                    </TableCell>

                    <TableCell align="center">
                      <Tooltip title={`${torrent.leechers || 0} leechers (downloading)`} arrow placement="top">
                        <Chip
                          icon={<Iconify icon="solar:arrow-down-bold" width={11} />}
                          label={torrent.leechers || 0}
                          size="small"
                          color={torrent.leechers > 0 ? 'error' : 'default'}
                          variant={torrent.leechers > 0 ? 'soft' : 'outlined'}
                          sx={{ fontWeight: 700, minWidth: 46 }}
                        />
                      </Tooltip>
                    </TableCell>

                    <TableCell align="center">
                      <Chip
                        label={torrent.indexer || torrent.tracker || 'Indexer'}
                        size="small"
                        variant="outlined"
                        sx={{ fontSize: '0.72rem', textTransform: 'capitalize' }}
                      />
                    </TableCell>

                    <TableCell align="center">
                      <Tooltip
                        title={torrent.pubDate ? (fDate(torrent.pubDate, 'DD MMM YYYY') || '') : ''}
                        arrow
                        placement="top"
                      >
                        <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                          {fAge(torrent.pubDate)}
                        </Typography>
                      </Tooltip>
                    </TableCell>

                    <TableCell align="right">
                      <Stack direction="row" spacing={0.75} justifyContent="flex-end" alignItems="center">
                        {/* Queue / Save */}
                        <Tooltip title={queued ? 'Remove from Queue' : 'Save to Magnet Queue'}>
                          <IconButton
                            size="small"
                            color={queued ? 'primary' : 'default'}
                            onClick={() => handleToggleQueue(torrent)}
                          >
                            <Iconify
                              icon={queued ? 'solar:bookmark-bold' : 'solar:bookmark-linear'}
                              width={19}
                            />
                          </IconButton>
                        </Tooltip>

                        {/* Copy Magnet URI */}
                        <Tooltip title={isCopied ? 'Magnet Copied!' : 'Copy Magnet Link'}>
                          <IconButton
                            size="small"
                            color={isCopied ? 'success' : 'default'}
                            disabled={isWorking}
                            onClick={() => handleCopyMagnet(torrent)}
                          >
                            <Iconify
                              icon={isCopied ? 'solar:check-circle-bold' : 'solar:magnet-bold-duotone'}
                              width={20}
                            />
                          </IconButton>
                        </Tooltip>

                        {/* Open Direct in Client */}
                        <Tooltip title="Launch Client (Magnet)">
                          <IconButton
                            size="small"
                            color="info"
                            disabled={isWorking}
                            onClick={() => handleOpenClient(torrent)}
                          >
                            <Iconify icon="solar:plain-bold-duotone" width={20} />
                          </IconButton>
                        </Tooltip>

                        {/* Download .torrent file to browser */}
                        <Tooltip title="Download .torrent file to browser">
                          <Button
                            size="small"
                            variant="contained"
                            color="primary"
                            disabled={isWorking}
                            onClick={() => handleDownload(torrent)}
                            startIcon={
                              isWorking ? (
                                <CircularProgress size={14} color="inherit" />
                              ) : (
                                <Iconify icon="solar:download-square-bold" width={16} />
                              )
                            }
                            sx={{ textTransform: 'none', px: 1.5, py: 0.5, fontWeight: 600 }}
                          >
                            {isWorking ? 'Downloading...' : 'Download'}
                          </Button>
                        </Tooltip>
                      </Stack>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Pagination */}
      {filteredTorrents.length > 0 && (
        <TablePagination
          rowsPerPageOptions={[10, 25, 50, 100]}
          component="div"
          count={filteredTorrents.length}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={handleChangePage}
          onRowsPerPageChange={handleChangeRowsPerPage}
          sx={{
            borderTop: (theme) => `1px solid ${theme.vars.palette.divider}`,
          }}
        />
      )}
    </Card>
  );
}
