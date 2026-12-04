import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { usePlayerSearch } from '@/hooks/usePlayer';

export default function Players() {
  // The query lives in the URL (?q=) so a search is linkable, survives a
  // reload, and matches the SearchAction advertised in index.html's structured
  // data. Typing updates the box immediately and the URL on a short debounce,
  // so the address bar never lags behind on every keystroke.
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = searchParams.get('q') ?? '';
  const [query, setQuery] = useState(urlQuery);

  // Follow browser back/forward and direct links.
  useEffect(() => {
    setQuery((current) => (current === urlQuery ? current : urlQuery));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlQuery]);

  const { results, loading, error } = usePlayerSearch(query);
  const trimmed = query.trim();
  const tooShort = trimmed.length > 0 && trimmed.length < 2;

  return (
    <div className="min-h-screen bg-[#0a1128] text-white">
      <header className="bg-[#0f172e] border-b border-[#1e2940] py-6">
        <div className="max-w-3xl mx-auto px-4">
          <Link to="/" className="text-[11px] text-gray-400 hover:text-[#00ff88] transition">
            ← Back to matches
          </Link>
          <h1 className="text-4xl font-black mb-2 mt-2">Players</h1>
          <p className="text-gray-400">Search any player for profiles, season statistics, career totals and transfers</p>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-10">
        <label htmlFor="player-search" className="block text-sm font-semibold mb-2 text-gray-300">
          Player name
        </label>
        <input
          id="player-search"
          type="search"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onBlur={() => {
            // Commit on blur so the URL reflects the search without a debounce.
            const next = new URLSearchParams(searchParams);
            if (query.trim()) next.set('q', query.trim());
            else next.delete('q');
            setSearchParams(next, { replace: true });
          }}
          placeholder="e.g. Son Heung-min"
          className="w-full px-4 py-3 rounded-lg bg-[#0f172e] border border-[#1e2940] text-white placeholder:text-gray-600 hover:border-[#2e3a50] focus:border-[#00ff88] focus:outline-none"
        />

        <div className="mt-6">
          {tooShort && <p className="text-sm text-gray-500">Keep typing — at least two characters.</p>}

          {loading && (
            <div className="space-y-2 animate-pulse">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-14 bg-[#0f172e] rounded-xl" />
              ))}
            </div>
          )}

          {!loading && error && (
            <div className="bg-[#0f172e] border border-[#1e2940] rounded-xl p-4">
              <p className="text-sm text-gray-300">{error}</p>
              <p className="text-[11px] text-gray-500 mt-1">
                Search needs a live provider lookup, so it is unavailable while the quota is exhausted.
              </p>
            </div>
          )}

          {!loading && !error && results?.players.length === 0 && (
            <p className="text-sm text-gray-400">
              No players matched “{results.query ?? trimmed}”.
            </p>
          )}

          {!loading && !error && results && results.players.length > 0 && (
            <>
              <p className="text-[11px] text-gray-500 mb-2">
                {results.players.length} match{results.players.length === 1 ? '' : 'es'}
                {results.total != null && results.total > results.players.length
                  ? ` of ${results.total.toLocaleString()}`
                  : ''}
              </p>
              <ul className="space-y-2">
                {results.players.map((p) => (
                  <li key={p.id}>
                    <Link
                      to={`/player/${p.id}`}
                      className="flex items-center gap-3 bg-[#0f172e] border border-[#1e2940] rounded-xl px-4 py-3 hover:border-[#00ff88]/50 transition-colors group"
                    >
                      {p.logo ? (
                        <img
                          src={p.logo}
                          alt=""
                          className="w-9 h-9 rounded-full object-cover bg-[#0a1128]"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).style.visibility = 'hidden';
                          }}
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-[#0a1128] flex items-center justify-center text-xs font-bold text-gray-600">
                          {p.name.slice(0, 1)}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold truncate group-hover:text-[#00ff88] transition-colors">
                          {p.name}
                        </div>
                        {p.fullName && p.fullName !== p.name && (
                          <div className="text-[11px] text-gray-500 truncate">{p.fullName}</div>
                        )}
                      </div>
                      <span className="text-[11px] text-gray-600 tabular-nums shrink-0">#{p.id}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}

          {!trimmed && (
            <p className="text-[11px] text-gray-600">
              This is the only name-based lookup in the app: the provider addresses every other player route by id.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
