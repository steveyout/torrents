'use client';

import { useMemo, useState, useCallback } from 'react';
import { paths } from '@/routes/paths';
import { varAlpha } from '@/theme/styles';
import { Iconify } from '@/components/iconify';
import { AdPair } from '@/components/ads';
import { trackSearch } from '@/utils/gtag';
import { useDebounce } from '@/hooks/use-debounce';
import { RouterLink } from '@/routes/components';
import { PostList } from '@/sections/movies/post-list';
import { PostSort } from '@/sections/movies/post-sort';
import { PostSearch } from '@/sections/movies/post-search';
import { HeroBanner } from '@/sections/movies/view/hero-banner';

import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';

import { CategoryView } from './category-view';

// ----------------------------------------------------------------------

const SORT_OPTIONS = [
  { value: 'popular', label: 'Popular' },
  { value: 'latest', label: 'Latest' },
  { value: 'topRated', label: 'Top Rated' },
];

const GAME_TABS = [
  { id: 'all', label: 'All Games', icon: 'solar:gamepad-bold' },
  { id: 'popular', label: 'Popular', icon: 'solar:flame-bold' },
  { id: 'recent', label: 'New Releases', icon: 'solar:fire-bold' },
  { id: 'topRated', label: 'Top Rated', icon: 'solar:star-bold' },
  { id: 'upcoming', label: 'Upcoming', icon: 'solar:calendar-date-bold' },
];

const SECTION_META = {
  popular: { title: 'Popular Games', icon: 'solar:flame-bold' },
  recent: { title: 'New & Recent Releases', icon: 'solar:fire-bold' },
  topRated: { title: 'Top Rated All-Time', icon: 'solar:star-bold' },
  upcoming: { title: 'Upcoming Games', icon: 'solar:calendar-date-bold' },
};

function applyGameSort(items, sortBy) {
  if (!items) return [];
  const cloned = [...items];

  if (sortBy === 'latest') {
    return cloned.sort((a, b) => {
      const dateA = new Date(a.release_date || 0).getTime();
      const dateB = new Date(b.release_date || 0).getTime();
      return dateB - dateA;
    });
  }
  if (sortBy === 'topRated') {
    return cloned.sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));
  }
  if (sortBy === 'popular') {
    return cloned.sort((a, b) => (b.vote_count || 0) - (a.vote_count || 0));
  }
  return cloned;
}

// ----------------------------------------------------------------------

export function GamesView({ categories = {}, igdbConfigured = false }) {
  const [activeTab, setActiveTab] = useState('all');
  const [sortBy, setSortBy] = useState('popular');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);

  const debouncedQuery = useDebounce(searchQuery);

  const hasAnyGames = useMemo(
    () => Object.values(categories).some((arr) => Array.isArray(arr) && arr.length > 0),
    [categories]
  );

  const handleSearch = useCallback(async (inputValue) => {
    setSearchQuery(inputValue);
    if (inputValue && inputValue.trim().length >= 2) {
      const q = inputValue.trim();
      trackSearch(q, 'games');
      setSearchLoading(true);
      try {
        const res = await fetch(`/api/igdb?q=${encodeURIComponent(q)}&limit=12`);
        if (res.ok) {
          const data = await res.json();
          setSearchResults(Array.isArray(data?.games) ? data.games : []);
        }
      } catch (err) {
        console.error('IGDB search error:', err);
      } finally {
        setSearchLoading(false);
      }
    } else {
      setSearchResults([]);
    }
  }, []);

  const heroItems = useMemo(() => {
    const pool = [...(categories.popular || []), ...(categories.topRated || [])];
    const seen = new Set();
    return pool
      .filter((g) => {
        if (!g?.id || !g?.backdrop_path || seen.has(g.id)) return false;
        seen.add(g.id);
        return true;
      })
      .slice(0, 5);
  }, [categories]);

  const visibleSections = useMemo(() => {
    if (activeTab === 'all') {
      return ['popular', 'recent', 'topRated', 'upcoming'].filter(
        (key) => Array.isArray(categories[key]) && categories[key].length > 0
      );
    }
    return Array.isArray(categories[activeTab]) && categories[activeTab].length > 0
      ? [activeTab]
      : [];
  }, [categories, activeTab]);

  // Fallback to raw torrent table if IGDB isn't configured or returned empty
  if (!igdbConfigured || !hasAnyGames) {
    return (
      <CategoryView
        category="games"
        title="Game Torrents"
        subtitle="Discover and download PC & indie games from healthy trackers."
        icon="solar:gamepad-bold-duotone"
        quickFilters={['PC', 'Action', 'RPG', 'Strategy', 'Indie', 'Simulation', 'Linux']}
      />
    );
  }

  return (
    <Box sx={{ position: 'relative', overflow: 'hidden' }}>
      <Box
        sx={{
          position: 'absolute',
          top: 0,
          left: '50%',
          transform: 'translateX(-50%)',
          width: '100%',
          maxWidth: 1440,
          height: 600,
          background: (t) =>
            `radial-gradient(ellipse at 50% 0%, ${varAlpha(t.vars.palette.primary.mainChannel, 0.15)} 0%, transparent 70%)`,
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />

      <HeroBanner items={heroItems} />

      <Container sx={{ pb: 12, position: 'relative', zIndex: 1 }}>
        {/* Tier 1: Frosted Glass Game Category Tabs */}
        <Box
          sx={{
            pt: { xs: 3, md: 4 },
            pb: 2,
            display: 'flex',
            justifyContent: { xs: 'flex-start', sm: 'center' },
          }}
        >
          <Box
            sx={{
              p: 0.75,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.75,
              maxWidth: '100%',
              overflowX: 'auto',
              scrollbarWidth: 'none',
              '&::-webkit-scrollbar': { display: 'none' },
              borderRadius: 3,
              bgcolor: (t) => varAlpha(t.vars.palette.background.paperChannel, 0.55),
              border: (t) => `1px solid ${varAlpha(t.vars.palette.grey['500Channel'], 0.12)}`,
              backdropFilter: 'blur(16px)',
              boxShadow: (t) => `0 4px 24px -4px ${varAlpha(t.vars.palette.common.blackChannel, 0.18)}`,
            }}
          >
            {GAME_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <Box
                  key={tab.id}
                  component="button"
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  sx={{
                    all: 'unset',
                    boxSizing: 'border-box',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 1,
                    px: { xs: 1.75, sm: 2.25 },
                    py: 1,
                    borderRadius: 2.25,
                    cursor: 'pointer',
                    fontWeight: active ? 700 : 500,
                    fontSize: '0.875rem',
                    whiteSpace: 'nowrap',
                    color: active ? 'common.white' : 'text.secondary',
                    bgcolor: active ? 'primary.main' : 'transparent',
                    boxShadow: active
                      ? (t) => `0 4px 16px ${varAlpha(t.vars.palette.primary.mainChannel, 0.42)}`
                      : 'none',
                    transition: 'all 0.22s cubic-bezier(0.4, 0, 0.2, 1)',
                    '&:hover': {
                      color: active ? 'common.white' : 'text.primary',
                      bgcolor: active ? 'primary.main' : 'action.hover',
                    },
                  }}
                >
                  <Iconify icon={tab.icon} width={18} />
                  {tab.label}
                </Box>
              );
            })}
          </Box>
        </Box>

        {/* Tier 2: Search & Sort Controls */}
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={2}
          justifyContent="space-between"
          alignItems={{ xs: 'stretch', md: 'center' }}
          sx={{ mb: 4, mt: 1.5 }}
        >
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Iconify icon="solar:gamepad-bold" width={24} sx={{ color: 'primary.main' }} />
            <Typography variant="h5" fontWeight={700}>
              Games Collection
            </Typography>
          </Stack>

          <Stack
            direction="row"
            spacing={1.5}
            alignItems="center"
            flexWrap="wrap"
            useFlexGap
            sx={{ width: { xs: 1, md: 'auto' } }}
          >
            <PostSearch
              query={debouncedQuery}
              results={searchResults}
              onSearch={handleSearch}
              loading={searchLoading}
              placeholder="Search games..."
              sx={{ width: { xs: 1, sm: 280, md: 340 } }}
              hrefItem={(item) => paths.torrent.details('game', item.id, item.title || item.name)}
            />
            <PostSort sort={sortBy} onSort={setSortBy} sortOptions={SORT_OPTIONS} />
            <Button
              component={RouterLink}
              href="/torrents?category=games"
              size="small"
              variant="soft"
              color="primary"
              startIcon={<Iconify icon="solar:magnet-bold" width={16} />}
              sx={{ textTransform: 'none', fontWeight: 700, height: 40 }}
            >
              Browse Raw Torrents
            </Button>
          </Stack>
        </Stack>

        {/* Category Sections */}
        <Stack spacing={8}>
          {visibleSections.map((key, sectionIdx) => {
            const meta = SECTION_META[key] || { title: key, icon: 'solar:gamepad-bold' };
            const sortedItems = applyGameSort(categories[key], sortBy);

            return (
              <Box key={key}>
                <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 3 }}>
                  <Iconify icon={meta.icon} width={24} sx={{ color: 'primary.main' }} />
                  <Typography variant="h4" fontWeight={700}>
                    {meta.title}
                  </Typography>
                  <Chip
                    label={sortedItems.length}
                    size="small"
                    color="primary"
                    variant="soft"
                    sx={{ fontWeight: 600, fontSize: '0.75rem' }}
                  />
                </Stack>

                <PostList posts={sortedItems} loading={false} />

                {sectionIdx === 1 && <AdPair sx={{ mt: 6, mb: 2 }} />}
              </Box>
            );
          })}
        </Stack>
      </Container>
    </Box>
  );
}
