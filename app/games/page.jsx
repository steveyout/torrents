import { GamesView } from '@/components/torrents';
import { isIgdbConfigured, getGamesByCategory } from '@/actions/igdb';

export const dynamic = 'force-dynamic';

export default async function GamesPage() {
  const configured = isIgdbConfigured();

  if (!configured) {
    return <GamesView categories={{}} igdbConfigured={false} />;
  }

  const [popular, recent, topRated, upcoming] = await Promise.all([
    getGamesByCategory('popular', 18),
    getGamesByCategory('recent', 18),
    getGamesByCategory('top_rated', 18),
    getGamesByCategory('upcoming', 18),
  ]);

  return (
    <GamesView
      igdbConfigured={configured}
      categories={{
        popular,
        recent,
        topRated,
        upcoming,
      }}
    />
  );
}
