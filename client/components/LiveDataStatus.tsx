import { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, RefreshCw, Cloud, Server, Archive } from 'lucide-react';
import { checkSportsHealth, isRelayConfigured } from '@/lib/sports-api';

interface Leg {
  ok: boolean;
  error?: string;
  liveMatches?: number | null;
  matchesToday?: number | null;
  responseMs?: number | null;
}

interface Health {
  server: Leg;
  relay: Leg & { configured: boolean };
}

/**
 * Compact banner that shows whether live events are reachable and which path
 * is serving them: the app server (direct) or the Supabase relay.
 */
export default function LiveDataStatus() {
  const [health, setHealth] = useState<Health | null>(null);
  const [checking, setChecking] = useState(true);

  const run = async () => {
    setChecking(true);
    try {
      const result = await checkSportsHealth(Intl.DateTimeFormat().resolvedOptions().timeZone);
      setHealth(result);
    } catch (err) {
      setHealth({
        server: { ok: false, error: err instanceof Error ? err.message : 'Check failed' },
        relay: { configured: isRelayConfigured(), ok: false, error: 'Check failed' },
      });
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    run();
    const interval = setInterval(run, 60000);
    return () => clearInterval(interval);
  }, []);

  if (!health) return null;

  const active: 'relay' | 'server' | 'source' | null = health.relay.ok
    ? 'relay'
    : health.server.ok
      ? 'server'
      : null;
  const relayConfigured = health.relay.configured;

  const tone = active
    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
    : 'border-amber-500/40 bg-amber-500/10 text-amber-200';

  const Icon = active ? CheckCircle2 : AlertTriangle;
  const activeLeg = active === 'relay' ? health.relay : active === 'server' ? health.server : null;

  return (
    <div className={`mb-6 rounded-lg border px-4 py-3 text-sm ${tone}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Icon className="w-4 h-4 shrink-0" />
        <span className="font-semibold">
          {active
            ? `Live events reachable — served by ${active === 'relay' ? 'Supabase relay' : 'app server'}`
            : relayConfigured
              ? 'Live events unreachable on both paths'
              : 'Live events unreachable — Supabase relay not configured'}
        </span>

        <span className="flex items-center gap-1 text-xs opacity-80">
          <Server className="w-3 h-3" />
          {health.server.ok ? 'direct: ok' : 'direct: blocked'}
        </span>
        <span className="flex items-center gap-1 text-xs opacity-80">
          <Cloud className="w-3 h-3" />
          {relayConfigured ? (health.relay.ok ? 'relay: ok' : 'relay: failed') : 'relay: not set'}
        </span>
        <span
          className="flex items-center gap-1 text-xs opacity-80"
          title="Snapshots are only read when the provider and the relay both fail; they are never preferred over a live answer."
        >
          <Archive className="w-3 h-3" />
          snapshot: last resort
        </span>

        {activeLeg?.liveMatches != null && (
          <span className="text-xs opacity-80">
            {activeLeg.liveMatches} live / {activeLeg.matchesToday ?? '?'} today
            {activeLeg.responseMs != null ? ` · ${activeLeg.responseMs}ms` : ''}
          </span>
        )}

        <button
          onClick={run}
          disabled={checking}
          className="ml-auto inline-flex items-center gap-1 text-xs px-2 py-1 rounded border border-current/30 hover:bg-white/5 disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${checking ? 'animate-spin' : ''}`} />
          {checking ? 'Checking' : 'Recheck'}
        </button>
      </div>

      {!active && (
        <p className="mt-2 text-xs opacity-80 leading-relaxed">
          {health.server.error ? `Direct: ${health.server.error}. ` : ''}
          {relayConfigured
            ? health.relay.error
              ? `Relay: ${health.relay.error}.`
              : ''
            : 'Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY and deploy the sports-relay function to keep live events reachable from restricted networks.'}
        </p>
      )}
    </div>
  );
}
