import TimelineEvent from "./TimelineEvent";

interface Event {
  minute: number;
  type: "goal" | "yellow" | "red" | "substitution";
  team: string;
  player?: string;
  playerOut?: string;
  playerIn?: string;
}

interface MatchTimelineProps {
  events?: Event[];
}

const defaultEvents: Event[] = [
  {
    minute: 12,
    type: "goal",
    team: "Arsenal",
    player: "Saka",
  },
  {
    minute: 28,
    type: "yellow",
    team: "Chelsea",
    player: "Enzo Fernandez",
  },
  {
    minute: 60,
    type: "substitution",
    team: "Arsenal",
    playerOut: "Martinelli",
    playerIn: "Trossard",
  },
  {
    minute: 72,
    type: "goal",
    team: "Arsenal",
    player: "Odegaard",
  },
];

export default function MatchTimeline({ events = defaultEvents }: MatchTimelineProps) {
  return (
    <div className="bg-[#141d2f] rounded-xl p-6 border border-[#1e2940]">
      <h2 className="text-xl font-bold mb-6">
        Match Timeline
      </h2>

      <div className="relative">
        <div className="absolute left-8 top-0 bottom-0 w-[2px] bg-[#1e2940]" />

        {events.map((event, index) => (
          <TimelineEvent
            key={index}
            event={event}
          />
        ))}
      </div>
    </div>
  );
}
