import { useMemo, useState } from "react";
import { AlertCircle, ArrowLeftRight, ChevronDown, Shirt, UserRound } from "lucide-react";
import {
  benchByPosition,
  lineupRows,
  type LineupPlayer,
  type LineupsResponse,
  type MatchEvent,
  type TeamLineup,
} from "@shared/sports-core";

interface LineupsPanelProps {
  lineups: LineupsResponse | null;
  loading?: boolean;
  error?: string | null;
  /** Match events, used to mark substitutions in real time. */
  events?: MatchEvent[];
  source?: string | null;
  onRefresh?: () => void;
}

interface SubstitutionPair {
  on: string;
  off: string;
  minute: number;
  addedTime: number;
  side: "home" | "away";
}

function PlayerChip({
  player,
  substitutedOff,
  substitutedOn,
  compact = false,
}: {
  player: LineupPlayer;
  substitutedOff?: SubstitutionPair;
  substitutedOn?: SubstitutionPair;
  compact?: boolean;
}) {
  const isOff = Boolean(substitutedOff);
  const isOn = Boolean(substitutedOn);

  return (
    <div
      className={`group relative flex flex-col items-center text-center ${compact ? "min-w-[52px]" : "min-w-[64px]"}`}
      title={`${player.name}${player.number ? ` · #${player.number}` : ""}${player.position !== "Unknown" ? ` · ${player.position}` : ""}`}
    >
      <div
        className={`relative flex items-center justify-center rounded-full font-bold shadow-lg transition-colors ${
          compact ? "w-7 h-7 text-[11px]" : "w-9 h-9 text-xs"
        } ${
          isOff
            ? "bg-red-500/15 border border-red-500/50 text-red-300"
            : isOn
              ? "bg-emerald-500/20 border border-emerald-400/60 text-emerald-300"
              : "bg-[#0a1128] border border-slate-600 text-white group-hover:border-[#00ff88]"
        }`}
      >
        {player.number ?? <UserRound className="w-3.5 h-3.5" />}
        {isOff && (
          <span className="absolute -bottom-1 -right-1 bg-red-600 text-white rounded-full w-3.5 h-3.5 flex items-center justify-center text-[8px] font-black">
            ↓
          </span>
        )}
        {isOn && (
          <span className="absolute -bottom-1 -right-1 bg-emerald-500 text-slate-950 rounded-full w-3.5 h-3.5 flex items-center justify-center text-[8px] font-black">
            ↑
          </span>
        )}
      </div>
      <span
        className={`mt-1 leading-tight truncate max-w-[76px] ${
          compact ? "text-[9px]" : "text-[10px]"
        } ${isOff ? "text-red-300/70 line-through" : isOn ? "text-emerald-300" : "text-slate-200"}`}
      >
        {player.name.split(" ").slice(-1)[0]}
      </span>
      {(isOff || isOn) && (
        <span className={`text-[8px] font-semibold ${isOff ? "text-red-400" : "text-emerald-400"}`}>
          {isOff ? `${substitutedOff!.minute}${substitutedOff!.addedTime ? `+${substitutedOff!.addedTime}` : ""}'` : ""}
          {isOn ? `${substitutedOn!.minute}${substitutedOn!.addedTime ? `+${substitutedOn!.addedTime}` : ""}'` : ""}
        </span>
      )}
    </div>
  );
}

/** Half-pitch: goalkeeper at the bottom, attack at the top. */
function Pitch({ team, subs, side }: { team: TeamLineup; subs: SubstitutionPair[]; side: "home" | "away" }) {
  const rows = useMemo(() => lineupRows(team), [team]);
  const offByName = useMemo(() => {
    const map = new Map<string, SubstitutionPair>();
    for (const s of subs) map.set(s.off, s);
    return map;
  }, [subs]);
  const onByName = useMemo(() => {
    const map = new Map<string, SubstitutionPair>();
    for (const s of subs) map.set(s.on, s);
    return map;
  }, [subs]);

  if (!rows.length) {
    return (
      <div className="flex flex-col items-center justify-center h-full py-10 text-slate-500 text-sm">
        <Shirt className="w-6 h-6 mb-2" />
        No starting XI published yet
      </div>
    );
  }

  return (
    <div className="relative rounded-lg overflow-hidden bg-gradient-to-b from-emerald-900/40 via-emerald-950/40 to-emerald-900/40 border border-emerald-800/40">
      {/* pitch markings */}
      <div className="absolute inset-3 border border-white/10 rounded" />
      <div className="absolute left-3 right-3 top-1/2 h-px bg-white/10" />
      <div className="absolute left-1/2 -translate-x-1/2 top-1/2 w-16 h-16 -translate-y-1/2 rounded-full border border-white/10" />

      <div className="relative flex flex-col justify-between gap-3 py-4 px-2" style={{ minHeight: 300 }}>
        {[...rows].reverse().map((row, rowIndex) => (
          <div key={`${side}-row-${rowIndex}`} className="flex items-start justify-center gap-1 flex-wrap">
            {row.map((player) => (
              <PlayerChip
                key={`${player.name}-${player.number ?? ""}`}
                player={player}
                substitutedOff={offByName.get(player.name)}
                substitutedOn={onByName.get(player.name)}
                compact
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Bench({ team, subs }: { team: TeamLineup; subs: SubstitutionPair[] }) {
  const groups = useMemo(() => benchByPosition(team), [team]);
  const onByName = useMemo(() => {
    const map = new Map<string, SubstitutionPair>();
    for (const s of subs) map.set(s.on, s);
    return map;
  }, [subs]);

  if (!groups.length) return null;

  return (
    <div className="mt-3">
      <h4 className="text-[10px] uppercase tracking-wide text-slate-500 mb-1.5 flex items-center gap-1">
        <Shirt className="w-3 h-3" /> Bench
      </h4>
      <div className="flex flex-wrap gap-1">
        {groups.flatMap((group) =>
          group.players.map((player) => {
            const used = onByName.get(player.name);
            return (
              <span
                key={`${team.name}-bench-${player.name}`}
                title={`${player.name}${player.number ? ` · #${player.number}` : ""} · ${group.position}`}
                className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] border ${
                  used
                    ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-300"
                    : "border-slate-700 bg-slate-800/60 text-slate-300"
                }`}
              >
                {player.number != null && <span className="text-slate-500">{player.number}</span>}
                <span className="truncate max-w-[92px]">{player.name}</span>
                {used && <span className="font-bold">↑</span>}
              </span>
            );
          }),
        )}
      </div>
    </div>
  );
}

function TeamHeader({ team, side }: { team: TeamLineup | null; side: "home" | "away" }) {
  return (
    <div className={`flex items-center gap-2 mb-2 ${side === "away" ? "justify-end text-right" : ""}`}>
      {team?.logo && <img src={team.logo} alt={team.name} className="w-7 h-7 object-contain" />}
      <div className={side === "away" ? "text-right" : ""}>
        <p className="font-semibold text-sm leading-tight">{team?.name || "Unknown"}</p>
        <p className="text-[11px] text-[#00ff88] font-mono">{team?.formation || "No formation"}</p>
      </div>
    </div>
  );
}

export default function LineupsPanel({ lineups, loading, error, events = [], source, onRefresh }: LineupsPanelProps) {
  const [open, setOpen] = useState(true);

  const subs = useMemo<SubstitutionPair[]>(() => {
    return events
      .filter((e) => e.type === "substitution")
      .map((e) => ({
        on: e.playerIn || "",
        off: e.playerOut || "",
        minute: e.minute,
        addedTime: e.addedTime,
        side: e.side,
      }))
      .filter((s) => s.on || s.off);
  }, [events]);

  const homeSubs = subs.filter((s) => s.side === "home");
  const awaySubs = subs.filter((s) => s.side === "away");

  const hasLineups = Boolean(lineups?.home || lineups?.away);
  const usedHome = homeSubs.filter((s) => s.on).length;
  const usedAway = awaySubs.filter((s) => s.on).length;

  return (
    <section className="bg-slate-900/50 rounded-2xl border border-slate-800 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-3 px-6 py-4 hover:bg-slate-800/30 transition-colors"
      >
        <div className="flex items-center gap-2">
          <Shirt className="w-5 h-5 text-[#00ff88]" />
          <h2 className="text-xl font-bold">Lineups</h2>
          {lineups?.confirmed && (
            <span className="text-[10px] uppercase tracking-wide px-2 py-0.5 rounded bg-[#00ff88]/15 text-[#00ff88] border border-[#00ff88]/30">
              Confirmed
            </span>
          )}
          {loading && (
            <span className="text-[10px] uppercase tracking-wide px-2 py-0.5 rounded bg-slate-700 text-slate-300">loading</span>
          )}
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          {source && <span className="uppercase tracking-wide hidden sm:inline">{source}</span>}
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? "" : "-rotate-90"}`} />
        </div>
      </button>

      {open && (
        <div className="px-6 pb-6">
          {error && !hasLineups ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <div>
                <p className="font-medium">Lineups not available yet</p>
                <p className="text-amber-200/70 mt-1 text-xs">{error}</p>
                {onRefresh && (
                  <button
                    type="button"
                    onClick={onRefresh}
                    className="mt-2 px-2.5 py-1 rounded bg-amber-500/20 border border-amber-500/40 hover:bg-amber-500/30 transition-colors text-xs"
                  >
                    Check again
                  </button>
                )}
              </div>
            </div>
          ) : !hasLineups ? (
            <p className="text-sm text-slate-400">
              Confirmed lineups appear here roughly 40 minutes before kick-off.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <TeamHeader team={lineups?.home || null} side="home" />
                  <Pitch team={lineups!.home!} subs={homeSubs} side="home" />
                  <Bench team={lineups!.home!} subs={homeSubs} />
                </div>
                <div>
                  <TeamHeader team={lineups?.away || null} side="away" />
                  <Pitch team={lineups!.away!} subs={awaySubs} side="away" />
                  <Bench team={lineups!.away!} subs={awaySubs} />
                </div>
              </div>

              {/* Real-time substitution feed */}
              <div className="mt-5 border-t border-slate-800 pt-4">
                <h4 className="text-xs uppercase tracking-wide text-slate-500 mb-2 flex items-center gap-1.5">
                  <ArrowLeftRight className="w-3.5 h-3.5" /> Substitutions
                  <span className="text-slate-600 normal-case tracking-normal">
                    ({usedHome + usedAway} used)
                  </span>
                </h4>
                {subs.length === 0 ? (
                  <p className="text-xs text-slate-500">No substitutions yet.</p>
                ) : (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
                    {[...subs]
                      .sort((a, b) => a.minute - b.minute || a.addedTime - b.addedTime)
                      .map((s, i) => (
                        <li key={`${s.side}-${s.on}-${s.off}-${i}`} className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#00ff88] w-12 shrink-0">
                            {s.minute}
                            {s.addedTime > 0 && `+${s.addedTime}`}&apos;
                          </span>
                          <span className="text-slate-500 w-14 shrink-0 truncate">
                            {s.side === "home" ? lineups?.home?.name || "Home" : lineups?.away?.name || "Away"}
                          </span>
                          <span className="text-emerald-300 truncate">{s.on}</span>
                          <ArrowLeftRight className="w-3 h-3 text-slate-600 shrink-0" />
                          <span className="text-red-300/80 truncate line-through">{s.off}</span>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
