interface MatchStatsPreviewProps {
  possessionHome: number;
  possessionAway: number;
  shotsHome: number;
  shotsAway: number;
}

export default function MatchStatsPreview({
  possessionHome,
  possessionAway,
  shotsHome,
  shotsAway,
}: MatchStatsPreviewProps) {
  return (
    <div className="space-y-4 mt-4">
      <div>
        <div className="flex justify-between text-xs mb-2">
          <span>{possessionHome}%</span>
          <span className="text-gray-400">Possession</span>
          <span>{possessionAway}%</span>
        </div>
        <div className="h-2 bg-[#1e2940] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#00C2FF] rounded-full"
            style={{ width: `${possessionHome}%` }}
          />
        </div>
      </div>

      <div>
        <div className="flex justify-between text-xs mb-2">
          <span>{shotsHome}</span>
          <span className="text-gray-400">Shots</span>
          <span>{shotsAway}</span>
        </div>
        <div className="h-2 bg-[#1e2940] rounded-full overflow-hidden">
          <div
            className="h-full bg-[#00E5A8] rounded-full"
            style={{ width: `${(shotsHome / (shotsHome + shotsAway)) * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
}
