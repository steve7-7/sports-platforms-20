import TimelineEvent from "./TimelineEvent";

interface TimelineEventData {
  minute: number;
  type:
    | "goal"
    | "ownGoal"
    | "penalty"
    | "missedPenalty"
    | "yellowCard"
    | "redCard"
    | "substitution"
    | "varGoalConfirmed"
    | "varGoalCancelled"
    | "varPenalty"
    | "varPenaltyCancelled"
    | "varGoalCancelledOffside";
  team: string;
  player?: string;
  playerOut?: string;
  playerIn?: string;
  assist?: string;
  reason?: string;
}

interface MatchTimelineProps {
  events: TimelineEventData[];
}

export default function MatchTimeline({
  events,
}: MatchTimelineProps) {
  return (
    <div className="bg-slate-900/50 rounded-2xl p-8 border border-slate-800">
      <h2 className="text-2xl font-bold mb-8">
        Match Timeline
      </h2>

      <div className="relative">
        <div className="absolute left-8 top-0 bottom-0 w-[2px] bg-gradient-to-b from-slate-700 to-slate-900" />

        {events.length > 0 ? (
          events.map((event, index) => (
            <TimelineEvent
              key={index}
              event={event}
            />
          ))
        ) : (
          <p className="text-slate-400 text-center py-8">
            No match events yet
          </p>
        )}
      </div>
    </div>
  );
}
