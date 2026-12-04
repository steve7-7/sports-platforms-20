/**
 * Keeping "today" honest, and keeping a stale snapshot from claiming to be live.
 *
 * Two problems this solves, both visible on a long-lived tab:
 *
 * 1. `today` was computed once with `useMemo(..., [])` and never changed. A tab
 *    left open past midnight kept requesting the previous day, so the page
 *    showed yesterday's finished games as though they were today's.
 *
 * 2. A snapshot is the last resort when the provider and the relay both fail.
 *    It stores whatever the provider said at capture time, including a game
 *    frozen mid-third-quarter with status `live`. Replayed hours later that
 *    game still says "LIVE · 5:12 left", which is worse than showing nothing:
 *    it is confidently wrong. Once a capture is older than the staleness
 *    window, a game that was still in progress must stop claiming to be live.
 */
import type {
  AmericanFootballMatch,
  BasketballMatch,
  LiveMatch,
} from '@shared/sports-core';
import type { SnapshotInfo } from '@/lib/sports-api';

/** How long a tab may stay on the previous day before it rolls over. */
const DAY_ROLLOVER_CHECK_MS = 30_000;

/**
 * Local calendar date as `YYYY-MM-DD`.
 *
 * `toLocaleDateString('en-CA')` yields that format directly, and using the
 * local calendar (rather than UTC) is what the date pickers mean by "today".
 */
export function localIsoDate(d: Date = new Date()): string {
  return d.toLocaleDateString('en-CA');
}

/**
 * Call `onChange` when the local calendar date rolls over.
 *
 * Returns an unsubscribe function. Checked on a timer rather than computed once
 * at mount so a tab left open overnight catches up on its own.
 */
export function watchLocalDay(onChange: (iso: string) => void): () => void {
  let current = localIsoDate();
  const check = () => {
    const next = localIsoDate();
    if (next !== current) {
      current = next;
      onChange(next);
    }
  };
  const timer = setInterval(check, DAY_ROLLOVER_CHECK_MS);
  // A tab restored from the background may have missed several rollovers.
  window.addEventListener('focus', check);
  document.addEventListener('visibilitychange', check);
  return () => {
    clearInterval(timer);
    window.removeEventListener('focus', check);
    document.removeEventListener('visibilitychange', check);
  };
}

/**
 * Was this payload captured long enough ago that its in-progress games should
 * no longer be presented as live?
 *
 * Only ever true for a real snapshot with a known capture time. A missing
 * timestamp is handled by `SnapshotInfo.stale`, which is already conservative.
 */
export function snapshotIsStale(snapshot: SnapshotInfo | null | undefined): boolean {
  return Boolean(snapshot?.stale);
}

/**
 * Demote in-progress games in a stale snapshot to `finished`.
 *
 * A game captured mid-play has a partial score, and calling it finished is not
 * exact either — but "finished" is the only status that stops the UI
 * re-drawing a live clock, and the SnapshotBadge next to it already says the
 * figures are old. Presenting a frozen third quarter as live is the outcome
 * worth avoiding.
 */
export function demoteStaleLiveGames<T extends { status: string }>(
  matches: T[],
  stale: boolean,
  finished = 'finished',
): T[] {
  if (!stale || !matches.some((m) => m.status === 'live')) return matches;
  return matches.map((m) =>
    m.status === 'live' ? ({ ...m, status: finished } as T) : m,
  );
}

/** Type-narrowed helpers so callers stay readable at the use site. */
export const demoteStaleBasketball = (matches: BasketballMatch[], stale: boolean) =>
  demoteStaleLiveGames(matches, stale) as BasketballMatch[];

export const demoteStaleAmericanFootball = (matches: AmericanFootballMatch[], stale: boolean) =>
  demoteStaleLiveGames(matches, stale) as AmericanFootballMatch[];

export const demoteStaleFootball = (matches: LiveMatch[], stale: boolean) =>
  demoteStaleLiveGames(matches, stale) as LiveMatch[];
