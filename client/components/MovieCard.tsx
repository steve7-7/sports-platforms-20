import { Star } from "lucide-react";

interface MovieCardProps {
  poster: string;
  title: string;
  rating: number;
  year: number;
}

export default function MovieCard({
  poster,
  title,
  rating,
  year,
}: MovieCardProps) {
  return (
    <div
      className="
      bg-slate-900
      rounded-3xl
      overflow-hidden
      border
      border-slate-800
      hover:scale-105
      transition
      cursor-pointer
    "
    >
      <img
        src={poster}
        alt={title}
        className="
          h-[350px]
          w-full
          object-cover
        "
      />

      <div className="p-4">

        <h3 className="font-bold">
          {title}
        </h3>

        <div className="flex justify-between mt-3">
          <span className="text-slate-400 text-sm">{year}</span>

          <span className="flex items-center gap-1 text-emerald-400">
            <Star size={14} />
            {rating}
          </span>
        </div>

      </div>
    </div>
  );
}
