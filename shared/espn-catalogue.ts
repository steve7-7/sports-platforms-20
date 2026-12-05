/**
 * ESPN's full catalogue: every sport and every league they publish scores for.
 *
 * The site started with 17 football leagues. This widens that to ESPN's whole
 * catalogue — 17 sports, ~360 leagues — without changing any page or component:
 * the existing match chains keep their shape and simply gain coverage.
 *
 * ## Why the catalogue is discovered rather than typed out
 *
 * A hand-maintained list of 360 league slugs would rot the first time ESPN
 * renames a competition, and a single typo would silently drop a league. So the
 * league lists live here as *verified* seeds (captured from
 * `sports.core.api.espn.com/v2/sports/<sport>/leagues`) and can be refreshed at
 * runtime from that same endpoint. `mergeCatalogue` unions the two, so a league
 * ESPN adds later appears without a code change, and the seed still covers us
 * when the discovery call fails.
 *
 * Sport slugs are NOT hand-listed either: `sports.core.api.espn.com/v2/sports`
 * is the authority, and `ESPN_SPORTS` below is its current answer. Cricket is
 * present there but publishes no leagues, so it is recorded and skipped.
 */

import type { LiveMatch } from './sports-core';

export interface EspnSport {
  /** ESPN sport slug, used verbatim in API paths. */
  slug: string;
  /** Human label for the UI and the league catalogue. */
  label: string;
  /** How a scoreboard's score should be read. */
  kind: 'team' | 'individual';
}

export interface EspnLeagueRef {
  sport: string;
  slug: string;
  name: string;
}

/** The 17 sports ESPN's core API lists, with how each one scores. */
export const ESPN_SPORTS: EspnSport[] = [
  { slug: 'soccer', label: 'Soccer', kind: 'team' },
  { slug: 'basketball', label: 'Basketball', kind: 'team' },
  { slug: 'football', label: 'American Football', kind: 'team' },
  { slug: 'baseball', label: 'Baseball', kind: 'team' },
  { slug: 'hockey', label: 'Hockey', kind: 'team' },
  { slug: 'mma', label: 'MMA', kind: 'individual' },
  { slug: 'racing', label: 'Racing', kind: 'individual' },
  { slug: 'golf', label: 'Golf', kind: 'individual' },
  { slug: 'tennis', label: 'Tennis', kind: 'individual' },
  { slug: 'rugby', label: 'Rugby', kind: 'team' },
  { slug: 'rugby-league', label: 'Rugby League', kind: 'team' },
  { slug: 'australian-football', label: 'Australian Football', kind: 'team' },
  { slug: 'lacrosse', label: 'Lacrosse', kind: 'team' },
  { slug: 'volleyball', label: 'Volleyball', kind: 'team' },
  { slug: 'water-polo', label: 'Water Polo', kind: 'team' },
  { slug: 'field-hockey', label: 'Field Hockey', kind: 'team' },
  // Listed as a sport, but `/leagues` returns an empty collection.
  { slug: 'cricket', label: 'Cricket', kind: 'team' },
];

/**
 * Verified league seeds per sport, captured 2026-12-05 from ESPN's core API.
 *
 * Soccer is the complete 219-slug set (ESPN reports 220; one slug was clipped
 * at a pagination boundary and is recovered by runtime discovery). The other
 * sports are the full lists. Names are filled in from the scoreboard response
 * at fetch time — ESPN always echoes the league's real name there — so a stale
 * label cannot mislead, it only affects sort order in the catalogue.
 */
const SOCCER_SLUGS = [
  'fifa.world', 'fifa.wwc', 'uefa.champions', 'eng.1', 'esp.1', 'usa.1',
  'usa.nwsl', 'uefa.europa', 'uefa.europa.conf', 'eng.league_cup',
  'concacaf.nations.league', 'uefa.nations', 'ger.1', 'ita.1', 'mex.1',
  'fifa.friendly', 'concacaf.leagues.cup', 'campeones.cup', 'usa.nwsl.cup',
  'fifa.shebelieves', 'uefa.wchampions', 'fifa.w.champions_cup', 'eng.w.1',
  'fra.1', 'eng.fa', 'esp.copa_del_rey', 'ger.dfb_pokal', 'ita.coppa_italia',
  'fra.coupe_de_france', 'ned.1', 'esp.super_cup', 'ita.super_cup',
  'fra.super_cup', 'ger.playoff.relegation', 'ger.super_cup', 'eng.2',
  'eng.charity', 'eng.w.promotion.relegation', 'concacaf.womens.championship',
  'fifa.wworldq.uefa', 'fifa.friendly.w', 'usa.open', 'conmebol.libertadores',
  'concacaf.champions', 'fifa.worldq.uefa', 'fifa.wcq.ply',
  'fifa.worldq.concacaf', 'fifa.worldq.afc', 'fifa.worldq.caf',
  'fifa.worldq.conmebol', 'fifa.worldq.ofc', 'fifa.wwcq.ply',
  'uefa.w.nations', 'usa.w.usl.1', 'uefa.champions_qual',
  'uefa.wchampions_qual', 'eng.w.fa', 'eng.w.league_cup', 'esp.w.1',
  'esp.copa_de_la_reina', 'fra.w.1', 'ned.cup', 'sco.1', 'sco.tennents',
  'sco.cis', 'aus.1', 'aus.w.1', 'ksa.1', 'ksa.kings.cup', 'por.1',
  'por.taca.portugal', 'tur.1', 'caf.nations', 'afc.champions',
  'caf.nations_qual', 'afc.cup', 'fifa.cwc', 'fifa.olympics',
  'fifa.w.olympics', 'concacaf.gold', 'concacaf.gold_qual', 'concacaf.w.gold',
  'concacaf.confederations_playoff', 'concacaf.w.champions_cup', 'uefa.euro',
  'uefa.euroq', 'uefa.weuro', 'uefa.euro_u21', 'uefa.super_cup',
  'conmebol.america', 'conmebol.america.femenina', 'usa.usl.1', 'usa.usl.l1',
  'usa.usl.l1.cup', 'mex.2', 'mex.w.1', 'global.finalissima',
  'global.u20.intercontinental_cup', 'global.w.finalissima', 'fifa.world.u20',
  'afc.asian.cup', 'afc.w.asian.cup', 'afc.cupq', 'aff.championship',
  'caf.w.nations', 'caf.championship', 'can.w.nsl', 'uefa.europa_qual',
  'uefa.europa.conf_qual', 'uefa.w.europa', 'fifa.intercontinental_cup',
  'afc.champions_qual', 'afc.cup_qual', 'club.friendly', 'nonfifa', 'rus.1',
  'rus.1.promotion.relegation', 'bel.1', 'bel.promotion.relegation', 'esp.2',
  'ger.2', 'ita.2', 'fra.1.promotion.relegation', 'fra.2',
  'por.1.promotion.relegation', 'aut.1', 'gre.1', 'chn.1',
  'global.club_challenge', 'ned.supercup', 'global.pinatar_cup',
  'friendly.emirates_cup', 'esp.joan_gamper', 'jpn.world_challenge',
  'global.arnold.clark_cup', 'fifa.conmebol.olympicsq',
  'fifa.concacaf.olympicsq', 'fifa.w.concacaf.olympicsq', 'fifa.world.u17',
  'fifa.wworld.u17', 'uefa.euro_u21_qual', 'uefa.euro.u19',
  'fifa.friendly_u21', 'ger.2.promotion.relegation', 'eng.trophy', 'eng.3',
  'eng.4', 'eng.5', 'eng.fa_qual', 'sco.1.promotion.relegation', 'sco.2',
  'sco.2.promotion.relegation', 'sco.challenge', 'sco.tennents_qual',
  'ned.playoff.relegation', 'ned.2', 'ned.3.promotion.relegation',
  'ned.w.knvb_cup', 'ned.w.1', 'swe.1', 'swe.1.promotion.relegation',
  'den.1', 'nor.1.promotion.relegation', 'nor.1', 'conmebol.sudamericana',
  'conmebol.recopa', 'arg.1', 'arg.copa', 'arg.copa_de_la_superliga',
  'arg.trofeo_de_la_campeones', 'arg.2', 'arg.supercopa',
  'arg.supercopa.internacional', 'arg.3', 'bra.supercopa_do_brazil', 'bra.1',
  'bra.2', 'bra.copa_do_brazil', 'bra.camp.carioca', 'bra.camp.paulista',
  'bra.camp.gaucho', 'bra.camp.mineiro', 'chi.super_cup', 'chi.1',
  'chi.1.promotion.relegation', 'chi.copa_chi', 'uru.1', 'uru.2',
  'col.superliga', 'col.1', 'col.copa', 'per.1', 'par.1', 'par.1.supercopa',
  'ecu.1', 'ven.1', 'bol.ply.rel', 'bol.copa', 'bol.1', 'jpn.1', 'mex.campeon',
  'concacaf.central.american.cup', 'concacaf.champions_cup', 'concacaf.u23',
  'hon.1', 'crc.1', 'gua.1', 'slv.1', 'fifa.intercontinental.cup',
  'afc.saff.championship', 'chn.1.promotion.relegation', 'ind.1', 'ind.2',
  'global.gulf_cup', 'caf.cosafa', 'caf.champions', 'caf.confed', 'rsa.1',
  'usa.ncaa.m.1', 'usa.ncaa.w.1',
];

const OTHER_SPORT_SLUGS: Record<string, string[]> = {
  basketball: [
    'nba', 'wnba', 'mens-college-basketball', 'womens-college-basketball',
    'nba-development', 'nba-summer-las-vegas', 'nba-summer-utah',
    'nba-summer-sacramento', 'nba-summer-orlando', 'nba-summer-california',
    'fiba', 'fiba-women', 'mens-olympics-basketball', 'womens-olympics-basketball',
    'basketball-champions-league',
  ],
  football: [
    'nfl', 'college-football', 'cfl', 'ufl', 'xfl',
  ],
  baseball: [
    'mlb', 'college-baseball', 'mens-college-world-series', 'caribbean-series',
    'dominican-winter-league', 'mexican-winter-league', 'puerto-rican-winter-league',
    'venezuelan-winter-league', 'world-baseball-classic', 'little-league-world-series',
    'kbo', 'npb',
  ],
  hockey: [
    'nhl', 'mens-college-hockey', 'womens-college-hockey', 'hockey-world-cup',
    'olympics-mens-ice-hockey', 'olympics-womens-ice-hockey', 'ahl',
  ],
  mma: ['absolute','affliction','bang-fighting','banni-fight','banzay','barracao',
    'battlezone','bellator','benevides','big-fight','blackout','bosnia','boxe',
    'brazilian-freestyle','budo','cage-warriors','dream','fng','ifc','ifl','k1',
    'ksw','lfa','lfc','m1','mfc','mvp','ofc','other','pancrase','pfl','pride',
    'proelite','rfa','rizin','roc','sfl','shark-fights','shooto-brazil',
    'shooto-japan','shoxc','strikeforce','tfc','tpf','ufc','vfc','wec','xfc'],
  racing: ['f1', 'nascar', 'indycar', 'nhra', 'formula-e'],
  golf: [
    'pga', 'lpga', 'champions-tour', 'masters', 'us-open', 'the-open',
    'pga-championship', 'ryder-cup', 'solheim-cup', 'presidents-cup',
  ],
  tennis: ['atp', 'wta'],
  rugby: ['268565','164205','180659','244293','271937','272073','267979','270557',
    '270559','2009','17567','242041','289271','289272','289277','289279','270555',
    '270563','236461','289274','282','283','289237','289262','289234'],
  'rugby-league': ['3'],
  'australian-football': ['afl'],
  lacrosse: [
    'mens-college-lacrosse', 'womens-college-lacrosse', 'premier-lacrosse-league',
    'national-lacrosse-league',
  ],
  volleyball: ['mens-college-volleyball', 'womens-college-volleyball'],
  'water-polo': ['mens-college-water-polo', 'womens-college-water-polo'],
  'field-hockey': ['womens-college-field-hockey'],
};

/** Build the seed catalogue: every sport's verified league slugs. */
export const ESPN_LEAGUE_SEED: EspnLeagueRef[] = [
  ...SOCCER_SLUGS.map((slug) => ({ sport: 'soccer', slug, name: slug })),
  ...Object.entries(OTHER_SPORT_SLUGS).flatMap(([sport, slugs]) =>
    slugs.map((slug) => ({ sport, slug, name: slug })),
  ),
];

export function findEspnSport(slug?: string | null): EspnSport | null {
  if (!slug) return null;
  const needle = slug.trim().toLowerCase();
  return ESPN_SPORTS.find((s) => s.slug === needle) ?? null;
}

/**
 * `basketball/nba/scoreboard` — the path segment shared by every sport.
 *
 * Takes an object rather than two positional strings on purpose: `(sport,
 * league)` and `(league, sport)` are both valid calls to the positional form,
 * and swapping them produces a real-looking URL that silently 404s. That bug
 * shipped once; this signature makes it impossible to write.
 */
export function espnSportScoreboardPath(parts: { sport: string; league: string }): string {
  return `${parts.sport}/${parts.league}/scoreboard`;
}

export function espnLeagueKey(league: Pick<EspnLeagueRef, 'sport' | 'slug'>): string {
  return `${league.sport}/${league.slug}`;
}

/**
 * Union a discovered catalogue with the seeds.
 *
 * Discovery wins on names (it is current); the seed fills any league discovery
 * missed. Returning a fresh array keeps callers from mutating the constants.
 */
export function mergeCatalogue(
  discovered: EspnLeagueRef[],
  seeds: EspnLeagueRef[] = ESPN_LEAGUE_SEED,
): EspnLeagueRef[] {
  const byKey = new Map<string, EspnLeagueRef>();
  for (const league of seeds) byKey.set(espnLeagueKey(league), { ...league });
  for (const league of discovered) {
    if (!league?.sport || !league?.slug) continue;
    const key = espnLeagueKey(league);
    const previous = byKey.get(key);
    byKey.set(key, {
      sport: league.sport,
      slug: league.slug,
      // Keep a real name over a bare slug; a slug is the fallback, not a label.
      name: league.name && league.name !== league.slug
        ? league.name
        : previous?.name ?? league.slug,
    });
  }
  return [...byKey.values()];
}

export function groupBySport(leagues: EspnLeagueRef[]): Array<{ sport: EspnSport; leagues: EspnLeagueRef[] }> {
  const order = new Map(ESPN_SPORTS.map((s, i) => [s.slug, i]));
  const buckets = new Map<string, EspnLeagueRef[]>();
  for (const league of leagues) {
    const list = buckets.get(league.sport) ?? [];
    list.push(league);
    buckets.set(league.sport, list);
  }
  return [...buckets.entries()]
    .map(([sport, list]) => ({
      sport: findEspnSport(sport) ?? { slug: sport, label: sport, kind: 'team' as const },
      leagues: [...list].sort((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => (order.get(a.sport.slug) ?? 99) - (order.get(b.sport.slug) ?? 99));
}

/**
 * Fetch the live catalogue from ESPN.
 *
 * One request per sport to `/leagues`, which returns `$ref` URLs; the slug is
 * the last path segment. If a sport errors it is skipped rather than failing
 * the whole catalogue — partial coverage is the point of a fallback source.
 */
export async function discoverEspnCatalogue(
  fetcher: typeof fetch,
  options: { base?: string; timeoutMs?: number } = {},
): Promise<{ leagues: EspnLeagueRef[]; failed: string[] }> {
  const base = (options.base || 'https://sports.core.api.espn.com/v2/sports').replace(/\/+$/, '');
  const timeoutMs = options.timeoutMs ?? 15_000;

  const results = await Promise.all(
    ESPN_SPORTS.map(async (sport) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetcher(`${base}/${sport.slug}/leagues?limit=1000`, {
          headers: { accept: 'application/json' },
          signal: controller.signal,
        });
        if (!res.ok) return { sport: sport.slug, leagues: [] as EspnLeagueRef[], ok: false };
        const payload = (await res.json()) as { items?: Array<{ $ref?: string }> };
        const leagues: EspnLeagueRef[] = [];
        for (const item of payload?.items ?? []) {
          const ref = item?.$ref;
          if (typeof ref !== 'string') continue;
          // .../leagues/<slug>?lang=en&region=us
          const slug = ref.split('/leagues/')[1]?.split('?')[0];
          if (slug) leagues.push({ sport: sport.slug, slug, name: slug });
        }
        return { sport: sport.slug, leagues, ok: true };
      } catch {
        return { sport: sport.slug, leagues: [] as EspnLeagueRef[], ok: false };
      } finally {
        clearTimeout(timer);
      }
    }),
  );

  return {
    leagues: results.flatMap((r) => r.leagues),
    failed: results.filter((r) => !r.ok).map((r) => r.sport),
  };
}

/** Does this payload contain any event at all? Used to skip empty leagues. */
export function hasEvents(payload: unknown): boolean {
  return Array.isArray((payload as { events?: unknown })?.events)
    && ((payload as { events: unknown[] }).events.length > 0);
}

/** The league's real name, echoed on every scoreboard response. */
export function leagueNameFromPayload(payload: unknown, fallback: string): string {
  const leagues = (payload as { leagues?: unknown })?.leagues;
  if (Array.isArray(leagues) && leagues.length > 0) {
    const first = leagues[0] as { name?: unknown; shortName?: unknown };
    if (typeof first?.name === 'string' && first.name.trim()) return first.name.trim();
    if (typeof first?.shortName === 'string' && first.shortName.trim()) return first.shortName.trim();
  }
  return fallback;
}

export type { LiveMatch };
