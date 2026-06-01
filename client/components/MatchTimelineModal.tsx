import { X } from 'lucide-react';

interface TimelineEvent {
  id: string;
  minute: number;
  type: 'goal' | 'yellow' | 'red' | 'substitution';
  player?: string;
  playerOut?: string;
  playerIn?: string;
}

interface MatchTimelineModalProps {
  open: boolean;
  onClose: () => void;
  events: TimelineEvent[];
}

export default function MatchTimelineModal({
  open,
  onClose,
  events,
}: MatchTimelineModalProps) {
  if (!open) return null;

  const getEventIcon = (type: string) => {
    switch (type) {
      case 'goal':
        return '⚽';
      case 'yellow':
        return '🟨';
      case 'red':
        return '🟥';
      case 'substitution':
        return '🔄';
      default:
        return '•';
    }
  };

  const getEventText = (event: TimelineEvent) => {
    switch (event.type) {
      case 'goal':
        return `Goal - ${event.player}`;
      case 'yellow':
        return `Yellow Card - ${event.player}`;
      case 'red':
        return `Red Card - ${event.player}`;
      case 'substitution':
        return `${event.playerOut} → ${event.playerIn}`;
      default:
        return '';
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex justify-center items-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#0D1523] rounded-3xl w-full max-w-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold">Match Timeline</h2>
          <button onClick={onClose} className="p-2 hover:bg-[#1e2940] rounded transition">
            <X size={20} />
          </button>
        </div>

        <div className="space-y-4 max-h-96 overflow-y-auto">
          {events.map((event) => (
            <div
              key={event.id}
              className="flex items-center gap-4 border-b border-[#1e2940] pb-3 last:border-b-0"
            >
              <span className="text-xl w-8 text-center">{getEventIcon(event.type)}</span>
              <div className="flex-1">
                <div className="font-semibold text-sm">{getEventText(event)}</div>
              </div>
              <span className="text-[#00E5A8] font-bold text-sm">{event.minute}'</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
