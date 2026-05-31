import { motion } from "framer-motion";
import {
  Goal,
  ArrowLeftRight,
  Square,
} from "lucide-react";

interface TimelineEventProps {
  event: {
    minute: number;
    type: "goal" | "yellow" | "red" | "substitution";
    team: string;
    player?: string;
    playerOut?: string;
    playerIn?: string;
  };
}

export default function TimelineEvent({ event }: TimelineEventProps) {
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

      default:
        return null;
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
        className="w-16 h-16 rounded-full bg-[#1e2940] flex items-center justify-center z-10"
      >
        {renderIcon()}
      </div>

      <div className="flex-1">
        <div className="flex justify-between">
          <span className="font-bold">
            {event.minute}'
          </span>

          <span className="text-gray-400">
            {event.team}
          </span>
        </div>

        {event.type === "goal" && (
          <p className="mt-2 text-gray-300">
            ⚽ Goal by{" "}
            <span className="font-semibold text-[#00ff88]">
              {event.player}
            </span>
          </p>
        )}

        {event.type === "yellow" && (
          <p className="mt-2 text-gray-300">
            🟨 Yellow Card for{" "}
            <span className="font-semibold">
              {event.player}
            </span>
          </p>
        )}

        {event.type === "red" && (
          <p className="mt-2 text-gray-300">
            🟥 Red Card for{" "}
            <span className="font-semibold">
              {event.player}
            </span>
          </p>
        )}

        {event.type ===
          "substitution" && (
          <div className="mt-2 text-gray-300">
            <p>
              🔄 {event.playerOut} →{" "}
              <span className="font-semibold text-cyan-400">
                {event.playerIn}
              </span>
            </p>
          </div>
        )}
      </div>
    </motion.div>
  );
}
