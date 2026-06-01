export default function MatchSkeleton() {
  return (
    <div className="bg-[#0D1523] rounded-3xl p-6 animate-pulse border border-[#1e2940]">
      <div className="h-4 bg-[#1e2940] rounded mb-4 w-24" />

      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-[#1e2940] rounded" />
          <div className="h-8 bg-[#1e2940] rounded w-20" />
        </div>
        <div className="h-8 bg-[#1e2940] rounded w-12" />
        <div className="flex items-center gap-4">
          <div className="h-8 bg-[#1e2940] rounded w-20" />
          <div className="w-12 h-12 bg-[#1e2940] rounded" />
        </div>
      </div>

      <div className="h-4 bg-[#1e2940] rounded w-32 mb-4" />

      <div className="space-y-2">
        <div className="h-3 bg-[#1e2940] rounded w-full" />
        <div className="h-3 bg-[#1e2940] rounded w-5/6" />
      </div>
    </div>
  );
}
