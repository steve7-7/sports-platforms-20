import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeftRight,
  ArrowRightLeft,
  Flag,
  Square,
  Target,
  Tv,
  Zap,
} from "lucide-react";
import type { MatchEvent, MatchEventType } from "@shared/sports-core";

interface TimelineEventProps {
  event: MatchEvent;
  /** True for events that just arrived on the latest poll. */
  isNew?: boolean;
  /** Compact variant used in sidebars/modals. */
  compact?: boolean;
}

const TYPE_STYLES: Record<MatchEventType, { ring: string; text: string; label: string }> = {
  goal: { ring: "bg-green-500/10 border-green-500/40", text: "text-green-400", label: "Goal" },
  penalty: { ring: "bg-orange-500/10 border-orange-500/40", text: "text-orange-400", label: "Penalty" },
  ownGoal: { ring: "bg-pink-500/10 border-pink-500/40", text: "text-pink-400", label: "Own goal" },
  missedPenalty: { ring: "bg-gray-500/10 border-gray-500/40", text: "text-gray-400", label: "Penalty missed" },
  yellowCard: { ring: "bg-yellow-500/10 border-yellow-500/40", text: "text-yellow-400", label: "Yellow card" },
  redCard: { ring: "bg-red-500/10 border-red-500/40", text: "text-red-400", label: "Red card" },
  substitution: { ring: "bg-cyan-500/10 border-cyan-500/40", text: "text-cyan-400", label: "Substitution" },
  varGoalConfirmed: { ring: "bg-purple-500/10 border-purple-500/40", text: "text-purple-300", label: "VAR: goal" },
  varGoalCancelled: { ring: "bg-purple-500/10 border-purple-500/40", text: "text-purple-300", label: "VAR: no goal" },
  varGoalCancelledOffside: { ring: "bg-purple-500/10 border-purple-500/40", text: "text-purple-300", label: "VAR: offside" },
  varPenalty: { ring: "bg-purple-500/10 border-purple-500/40", text: "text-purple-300", label: "VAR: penalty" },
  varPenaltyCancelled: { ring: "bg-purple-500/10 border-purple-500/40", text: "text-purple-300", label: "VAR: no penalty" },
  other: { ring: "bg-slate-500/10 border-slate-500/40", text: "text-slate-300", label: "Event" },
};

function EventIcon({ type }: { type: MatchEventType }) {
  const cls = "w-[18px] h-[18px]";
  switch (type) {
    case "goal":
      return <Target className={cls} />;
    case "penalty":
      return <Zap className={cls} />;
    case "ownGoal":
      return <Flag className={cls} />;
    case "missedPenalty":
      return <Target className={`${cls} opacity-40`} />;
    case "yellowCard":
      return <Square className={`${cls} fill-current`} />;
    case "redCard":
      return <Square className={`${cls} fill-current`} />;
    case "substitution":
      return <ArrowLeftRight className={cls} />;
    case "varGoalConfirmed":
    case "varGoalCancelled":
    case "varGoalCancelledOffside":
    case "varPenalty":
    case "varPenaltyCancelled":
      return <Tv className={cls} />;
    default:
      return <AlertCircle className={cls} />;
  }
}

/** "45+1'" with the added time emphasised. */
function Clock({ event }: { event: MatchEvent }) {
  return (
    <span className="font-mono text-sm font-bold whitespace-nowrap">
      {event.minute}
      {event.addedTime > 0 && <span className="text-[#00ff88]">+{event.addedTime}</span>}'
    </span>
  );
}

function EventBody({ event }: { event: MatchEvent }) {
  const style = TYPE_STYLES[event.type];

  if (event.type === "substitution") {
    return (
      <div className="text-sm space-y-0.5">
        <div className="flex items-center gap-1.5">
          <ArrowRightLeft className="w-3.5 h-3.5 text-green-400 shrink-0" />
          <span className="font-semibold text-green-300">{event.playerIn || "Unknown"}</span>
        </div>
        {event.playerOut && (
          <div className="flex items-center gap-1.5 pl-5 text-slate-400">
            <span className="text-red-400">↙</span>
            <span className="line-through">{event.playerOut}</span>
            <span className="text-[10px] uppercase tracking-wide text-slate-500">off</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="text-sm">
      <span className={`font-semibold ${style.text}`}>{style.label}</span>
      {event.player && <span className="text-white"> — {event.player}</span>}
      {(event.type === "goal" || event.type === "penalty" || event.type === "varGoalConfirmed") && event.assist && (
        <span className="text-slate-400"> (assist: <span className="text-green-300">{event.assist}</span>)</span>
      )}
      {event.type === "penalty" && <span className="text-slate-400"> from the spot</span>}
      {event.type === "missedPenalty" && <span className="text-slate-400"> — no goal</span>}
    </div>
  );
}

export default function TimelineEvent({ event, isNew = false, compact = false }: TimelineEventProps) {
  const style = TYPE_STYLES[event.type];

  if (compact) {
    return (
      <div className={`flex items-center gap-3 py-2 ${isNew ? "animate-pulse" : ""}`}>
        <Clock event={event} />
        <span className={`flex items-center justify-center w-7 h-7 rounded-full border ${style.ring} ${style.text}`}>
          <EventIcon type={event.type} />
        </span>
        <div className="min-w-0">
          <EventBody event={event} />
        </div>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, x: -16 }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.3 }}
      className={`flex gap-4 mb-6 relative ${event.side === "away" ? "flex-row-reverse text-right" : ""}`}
    >
      {/* Icon */}
      <div
        className={`w-14 h-14 shrink-0 rounded-full border flex items-center justify-center z-10 ${style.ring} ${style.text} ${
          isNew ? "ring-2 ring-[#00ff88]/60" : ""
        }`}
      >
        <EventIcon type={event.type} />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className={`flex items-baseline gap-2 ${event.side === "away" ? "justify-start flex-row-reverse" : ""}`}>
          <Clock event={event} />
          <span className="text-slate-400 text-xs truncate">{event.teamName}</span>
          {isNew && (
            <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-[#00ff88]/15 text-[#00ff88]">
              new
            </span>
          )}
        </div>
        <div className="mt-1">
          <EventBody event={event} />
        </div>
        {event.addedTime > 0 && (
          <p className="text-[11px] text-slate-500 mt-1">
            {event.firstHalf ? "Half-time" : "Full-time"} stoppage time ({event.addedTime}&apos;)
          </p>
        )}
      </div>
    </motion.div>
  );
}
