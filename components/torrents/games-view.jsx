'use client';

import { useState, useEffect } from 'react';
import { Iconify } from '@/components/iconify';
import { CategoryView } from './category-view';

import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import CardActionArea from '@mui/material/CardActionArea';
import { alpha } from '@mui/material/styles';

const GAME_QUICK_FILTERS = ['PC', 'Action', 'RPG', 'Strategy', 'Indie', 'Simulation', 'Linux'];

export function GamesView() {
  const [igdbGames, setIgdbGames] = useState([]);
  const [igdbConfigured, setIgdbConfigured] = useState(false);
  const [selectedGameQuery, setSelectedGameQuery] = useState('');

  useEffect(() => {
    let active = true;

    fetch('/api/igdb?limit=12')
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setIgdbConfigured(Boolean(data?.configured));
        setIgdbGames(Array.isArray(data?.games) ? data.games : []);
      })
      .catch(() => {
        if (active) {
          setIgdbConfigured(false);
          setIgdbGames([]);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const igdbSection = igdbConfigured && igdbGames.length > 0 && (
    <Box sx={{ mb: 4 }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
        <Iconify icon="solar:star-circle-bold-duotone" width={22} sx={{ color: 'primary.main' }} />
        <Typography variant="h6" fontWeight={700}>
          Top Rated Games (IGDB)
        </Typography>
        <Typography variant="caption" color="text.secondary">
          Click a game to search torrents
        </Typography>
      </Stack>

      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: {
            xs: 'repeat(2, 1fr)',
            sm: 'repeat(3, 1fr)',
            md: 'repeat(4, 1fr)',
            lg: 'repeat(6, 1fr)',
          },
        }}
      >
        {igdbGames.map((game) => (
          <Card
            key={game.id}
            sx={{
              borderRadius: 2,
              overflow: 'hidden',
              border: (theme) =>
                selectedGameQuery === game.name
                  ? `2px solid ${theme.palette.primary.main}`
                  : `1px solid ${theme.palette.divider}`,
              transition: 'transform 0.2s ease, box-shadow 0.2s ease',
              '&:hover': {
                transform: 'translateY(-3px)',
                boxShadow: (theme) => `0 12px 24px -8px ${alpha(theme.palette.common.black, 0.4)}`,
              },
            }}
          >
            <CardActionArea onClick={() => setSelectedGameQuery(game.name)} sx={{ height: '100%' }}>
              <Box sx={{ position: 'relative', aspectRatio: '3 / 4', bgcolor: 'background.neutral' }}>
                {game.coverUrl && (
                  <Box
                    component="img"
                    src={game.coverUrl}
                    alt={game.name}
                    loading="lazy"
                    sx={{ width: 1, height: 1, objectFit: 'cover', display: 'block' }}
                  />
                )}
                {game.rating !== null && (
                  <Chip
                    label={`${game.rating}%`}
                    size="small"
                    color={game.rating >= 80 ? 'success' : 'warning'}
                    sx={{
                      position: 'absolute',
                      top: 8,
                      right: 8,
                      fontWeight: 800,
                      height: 22,
                      fontSize: '0.7rem',
                    }}
                  />
                )}
              </Box>
              <Box sx={{ p: 1.25 }}>
                <Typography variant="subtitle2" fontWeight={700} noWrap>
                  {game.name}
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>
                  {[game.releaseYear, game.genres?.[0]].filter(Boolean).join(' · ') || 'Game'}
                </Typography>
              </Box>
            </CardActionArea>
          </Card>
        ))}
      </Box>
    </Box>
  );

  return (
    <CategoryView
      category="games"
      title="Game Torrents"
      subtitle="Discover top-rated PC & indie games with official IGDB metadata and search healthy trackers."
      icon="solar:gamepad-bold-duotone"
      quickFilters={GAME_QUICK_FILTERS}
      externalQuery={selectedGameQuery}
      topSlot={igdbSection}
    />
  );
}
