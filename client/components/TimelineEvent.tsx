import { motion } from "framer-motion";
import {
  Goal,
  ArrowLeftRight,
  Square,
  AlertCircle,
  Zap,
  Heart,
  Minus,
} from "lucide-react";

interface TimelineEventProps {
  event: {
    minute: number;
    type: "goal" | "yellow" | "red" | "substitution" | "var" | "penalty" | "ownGoal" | "missedPenalty";
    team: string;
    player?: string;
    playerOut?: string;
    playerIn?: string;
    assist?: string;
  };
}

export default function TimelineEvent({
  event,
}: TimelineEventProps) {
  const renderIcon = () => {
    switch (event.type) {
      case "goal":
        return (
          <Goal
            size={18}
            className="text-green-400"
          />
        );
      case "yellow":
        return (
          <Square
            size={18}
            className="text-yellow-400"
          />
        );
      case "red":
        return (
          <Square
            size={18}
            className="text-red-500"
          />
        );
      case "substitution":
        return (
          <ArrowLeftRight
            size={18}
            className="text-cyan-400"
          />
        );
      case "var":
        return (
          <AlertCircle
            size={18}
            className="text-purple-400"
          />
        );
      case "penalty":
        return (
          <Zap
            size={18}
            className="text-orange-400"
          />
        );
      case "ownGoal":
        return (
          <Heart
            size={18}
            className="text-pink-400"
          />
        );
      case "missedPenalty":
        return (
          <Minus
            size={18}
            className="text-gray-400"
          />
        );
      default:
        return null;
    }
  };

  const getEventColor = () => {
    switch (event.type) {
      case "goal":
        return "bg-green-500/10";
      case "yellow":
        return "bg-yellow-500/10";
      case "red":
        return "bg-red-500/10";
      case "substitution":
        return "bg-cyan-500/10";
      case "var":
        return "bg-purple-500/10";
      case "penalty":
        return "bg-orange-500/10";
      case "ownGoal":
        return "bg-pink-500/10";
      case "missedPenalty":
        return "bg-gray-500/10";
      default:
        return "bg-slate-500/10";
    }
  };

  return (
    <motion.div
      initial={{
        opacity: 0,
        x: -20,
      }}
      whileInView={{
        opacity: 1,
        x: 0,
      }}
      viewport={{ once: true }}
      className="flex gap-5 mb-8 relative"
    >
      <div
        className={`
        w-16
        h-16
        rounded-full
        ${getEventColor()}
        flex
        items-center
        justify-center
        z-10
        border border-slate-700
      `}
      >
        {renderIcon()}
      </div>

      <div className="flex-1">
        <div className="flex justify-between">
          <span className="font-bold text-sm">
            {event.minute}'
          </span>

          <span className="text-slate-400 text-sm">
            {event.team}
          </span>
        </div>

        {event.type === "goal" && (
          <p className="mt-2 text-sm">
            ⚽ Goal by{" "}
            <span className="font-semibold text-green-400">
              {event.player}
            </span>
            {event.assist && (
              <>
                {" "}
                (Assist: <span className="text-green-300">{event.assist}</span>)
              </>
            )}
          </p>
        )}

        {event.type === "yellow" && (
          <p className="mt-2 text-sm">
            🟨 Yellow Card for{" "}
            <span className="font-semibold text-yellow-400">
              {event.player}
            </span>
          </p>
        )}

        {event.type === "red" && (
          <p className="mt-2 text-sm">
            🟥 Red Card for{" "}
            <span className="font-semibold text-red-400">
              {event.player}
            </span>
          </p>
        )}

        {event.type === "substitution" && (
          <div className="mt-2 text-sm">
            <p>
              🔄{" "}
              <span className="text-cyan-400 font-semibold">
                {event.playerOut}
              </span>{" "}
              →{" "}
              <span className="text-cyan-400 font-semibold">
                {event.playerIn}
              </span>
            </p>
          </div>
        )}

        {event.type === "var" && (
          <p className="mt-2 text-sm text-purple-400">
            📺 VAR Review
          </p>
        )}

        {event.type === "penalty" && (
          <p className="mt-2 text-sm">
            ⚡ Penalty awarded to{" "}
            <span className="font-semibold text-orange-400">
              {event.player}
            </span>
          </p>
        )}

        {event.type === "ownGoal" && (
          <p className="mt-2 text-sm">
            🎯 Own Goal by{" "}
            <span className="font-semibold text-pink-400">
              {event.player}
            </span>
          </p>
        )}

        {event.type === "missedPenalty" && (
          <p className="mt-2 text-sm">
            ❌ Missed Penalty by{" "}
            <span className="font-semibold text-gray-400">
              {event.player}
            </span>
          </p>
        )}
      </div>
    </motion.div>
  );
}
