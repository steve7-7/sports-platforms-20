import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Radio, WifiOff } from "lucide-react";
import MatchTimeline from "@/components/MatchTimeline";
import LineupsPanel from "@/components/LineupsPanel";
import MatchStatsPanel from "@/components/MatchStatsPanel";
import BoxScorePanel from "@/components/BoxScorePanel";
import MomentumPanel from "@/components/MomentumPanel";
import SnapshotBadge from "@/components/SnapshotBadge";
import { useMatchEvents } from "@/hooks/useMatchEvents";
import { useLineups } from "@/hooks/useLineups";
import { useBoxScore, useMatchStatistics } from "@/hooks/useMatchStats";
import { useMomentum } from "@/hooks/useMomentum";

function TeamBadge({
  logo,
  name,
  fallback,
}: {
  logo?: string;
  name: string;
  fallback: string;
}) {
  return (
    <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-[#0f172e] border border-[#1e2940] flex items-center justify-center overflow-hidden">
      {logo ? (
        <img src={logo} alt={name} className="w-11 h-11 object-contain" loading="lazy" />
      ) : (
        <span className="text-2xl">{fallback}</span>
      )}
    </div>
  );
}

function StatusPill({ status, minute, state }: { status: string; minute: number; state?: string }) {
  if (status === "live") {
    return (
      <div className="flex items-center justify-center gap-2">
        <motion.div
          animate={{ scale: [1, 1.4, 1], opacity: [1, 0.5, 1] }}
          transition={{ duration: 1.5, repeat: Infinity }}
          className="w-2 h-2 rounded-full bg-red-500"
        />
        <span className="text-red-400 font-semibold">
          LIVE {minute > 0 ? `${minute}'` : ""}
        </span>
      </div>
    );
  }
  if (status === "halftime") {
    return <span className="text-amber-400 font-semibold">HALF TIME</span>;
  }
  if (status === "finished") {
    return <span className="text-gray-400">Final Score</span>;
  }
  return <span className="text-cyan-400 font-medium">{state || "Scheduled"}</span>;
}

function StatBar({
  label,
  home,
  away,
  color,
}: {
  label: string;
  home: number;
  away: number;
  color: string;
}) {
  const total = home + away;
  const pct = total > 0 ? (home / total) * 100 : 50;
  return (
    <div className="mb-6 last:mb-0">
      <div className="flex justify-between text-sm mb-2 text-gray-400">
        <span className="text-white font-medium">{home}</span>
        <span>{label}</span>
        <span className="text-white font-medium">{away}</span>
      </div>
      <div className="h-2 bg-[#0a1128] rounded-full overflow-hidden">
        <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function MatchDetail() {
  // The route declares this param as :matchId (see client/App.tsx). Reading a
  // differently named key silently yields undefined and the page then renders
  // its "Match not found" branch for every valid URL.
  const { matchId: id } = useParams();
  const navigate = useNavigate();

  const {
    match,
    events,
    summary,
    scoreFromEvents,
    loading,
    error,
    source,
    snapshot,
    newEvents,
    updatedAt,
    refetch,
  } = useMatchEvents(id, {
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    refreshInterval: 30000,
  });

  const {
    lineups,
    loading: lineupsLoading,
    error: lineupsError,
    source: lineupsSource,
    refetch: refetchLineups,
  } = useLineups(id);

  const {
    stats,
    loading: statsLoading,
    error: statsError,
    source: statsSource,
    refetch: refetchStats,
  } = useMatchStatistics(id);

  const {
    boxScore,
    loading: boxLoading,
    error: boxError,
    source: boxSource,
    refetch: refetchBox,
  } = useBoxScore(id);

  const {
    momentum,
    loading: momentumLoading,
    error: momentumError,
    source: momentumSource,
    refetch: refetchMomentum,
  } = useMomentum(id);

  if (!id) {
    return (
      <div className="min-h-screen bg-[#0a1128] text-white flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">Match not found</h1>
          <button
            onClick={() => navigate("/")}
            className="bg-[#00ff88] hover:bg-[#00e67e] text-black px-6 py-2 rounded-lg font-semibold"
          >
            Go back home
          </button>
        </div>
      </div>
    );
  }

  if (loading && !match) {
    return (
      <div className="min-h-screen bg-[#0a1128] text-white flex items-center justify-center">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-[#00ff88]/30 border-t-[#00ff88] rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-400">Loading match events…</p>
        </div>
      </div>
    );
  }

  if (!match) {
    return (
      <div className="min-h-screen bg-[#0a1128] text-white flex items-center justify-center px-4">
        <div className="text-center max-w-md">
          <WifiOff className="w-10 h-10 text-gray-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold mb-2">Match unavailable</h1>
          <p className="text-gray-400 mb-6 text-sm">{error || "This fixture could not be loaded from any source."}</p>
          <button
            onClick={() => navigate("/")}
            className="bg-[#00ff88] hover:bg-[#00e67e] text-black px-6 py-2 rounded-lg font-semibold"
          >
            Go back home
          </button>
        </div>
      </div>
    );
  }

  // Prefer the provider score; fall back to the score derived from the event feed.
  const homeScore = match.homeScore || scoreFromEvents?.home || 0;
  const awayScore = match.awayScore || scoreFromEvents?.away || 0;

  return (
    <div className="min-h-screen bg-[#0a1128] text-white pb-12">
      {/* Header */}
      <div className="bg-gradient-to-b from-[#141d2f] to-[#0a1128] border-b border-[#1e2940]">
        <div className="max-w-6xl mx-auto px-4 py-8">
          <button
            onClick={() => navigate("/")}
            className="flex items-center gap-2 text-[#00ff88] hover:text-[#00e67e] mb-6 transition"
          >
            <ArrowLeft size={20} />
            Back
          </button>

          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center">
            {match.league && (
              <div className="flex items-center justify-center gap-2 text-xs uppercase tracking-wide text-gray-400 mb-4">
                <Radio className="w-3.5 h-3.5" />
                {match.league}
              </div>
            )}
            <div className="flex items-center justify-between mb-8">
              <div className="flex-1">
                <TeamBadge logo={match.homeTeamLogo} name={match.homeTeam} fallback="🏠" />
                <h1 className="text-xl sm:text-2xl font-bold">{match.homeTeam}</h1>
              </div>

              <div className="px-4 sm:px-8">
                <div className="text-5xl sm:text-6xl font-black text-[#00ff88] mb-2">
                  {homeScore} - {awayScore}
                </div>
                <StatusPill status={match.status} minute={match.minute} state={match.state} />
              </div>

              <div className="flex-1">
                <TeamBadge logo={match.awayTeamLogo} name={match.awayTeam} fallback="✈️" />
                <h1 className="text-xl sm:text-2xl font-bold">{match.awayTeam}</h1>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-8">
            <LineupsPanel
              lineups={lineups}
              loading={lineupsLoading}
              error={lineupsError}
              events={events}
              source={lineupsSource}
              onRefresh={refetchLineups}
            />

            <MatchTimeline
              events={events}
              summary={summary}
              newEvents={newEvents}
              onRefresh={refetch}
              loading={loading}
              error={error}
              source={source}
              updatedAt={updatedAt}
            />

            <BoxScorePanel
              boxScore={boxScore}
              loading={boxLoading}
              error={boxError}
              source={boxSource}
              onRefresh={refetchBox}
            />
          </div>

          <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-6">
            {/* Derived momentum: recent form, head-to-head, live pressure */}
            <MomentumPanel
              momentum={momentum}
              loading={momentumLoading}
              error={momentumError}
              source={momentumSource}
              onRefresh={refetchMomentum}
              homeName={match.homeTeam}
              awayName={match.awayTeam}
            />

            {/* Provider team statistics (possession, shots, passes, xG…) */}
            <MatchStatsPanel
              stats={stats}
              loading={statsLoading}
              error={statsError}
              source={statsSource}
              onRefresh={refetchStats}
              homeName={match.homeTeam}
              awayName={match.awayTeam}
            />

            {/* Event-derived summary, kept as a fallback when the provider
                has no team statistics for this competition. */}
            {!stats?.rows.length && summary && summary.total > 0 && (
              <div className="bg-slate-900/50 rounded-2xl p-6 border border-slate-800">
                <h3 className="text-lg font-bold mb-4">From the event feed</h3>
                <StatBar label="Goals" home={scoreFromEvents?.home ?? 0} away={scoreFromEvents?.away ?? 0} color="bg-green-500" />
                <StatBar
                  label="Cards"
                  home={events.filter((e) => e.side === "home" && (e.type === "yellowCard" || e.type === "redCard")).length}
                  away={events.filter((e) => e.side === "away" && (e.type === "yellowCard" || e.type === "redCard")).length}
                  color="bg-yellow-500"
                />
                <StatBar
                  label="Substitutions"
                  home={events.filter((e) => e.side === "home" && e.type === "substitution").length}
                  away={events.filter((e) => e.side === "away" && e.type === "substitution").length}
                  color="bg-cyan-500"
                />
                <StatBar
                  label="VAR checks"
                  home={events.filter((e) => e.side === "home" && e.type.startsWith("var")).length}
                  away={events.filter((e) => e.side === "away" && e.type.startsWith("var")).length}
                  color="bg-purple-500"
                />
              </div>
            )}

            {/* Injury time panel */}
            <div className="bg-slate-900/50 rounded-2xl p-6 border border-slate-800">
              <h3 className="text-lg font-bold mb-3">Stoppage time</h3>
              {summary && summary.injuryTimeEvents > 0 ? (
                <ul className="space-y-2 text-sm">
                  {events
                    .filter((e) => e.addedTime > 0)
                    .map((e) => (
                      <li key={e.id} className="flex items-start gap-2">
                        <span className="font-mono font-bold text-[#00ff88] whitespace-nowrap">
                          {e.minute}+{e.addedTime}&apos;
                        </span>
                        <span className="text-gray-300">{e.description}</span>
                      </li>
                    ))}
                </ul>
              ) : (
                <p className="text-sm text-gray-400">
                  {match.status === "upcoming"
                    ? "Added time is announced when the fourth official signals it."
                    : "No stoppage-time events recorded for this match."}
                </p>
              )}
            </div>

            <div className="text-[11px] text-gray-500 text-center flex items-center justify-center gap-2 flex-wrap">
              {source && source !== "snapshot" ? `data via ${source}` : ""}
              <SnapshotBadge source={source} info={snapshot} />
              {updatedAt ? <span>· {new Date(updatedAt).toLocaleTimeString()}</span> : ""}
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
