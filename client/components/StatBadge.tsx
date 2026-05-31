interface StatBadgeProps {
  icon: React.ReactNode;
  value: number | string;
  label: string;
  color?: string;
}

export default function StatBadge({
  icon,
  value,
  label,
  color = "text-cyan-400",
}: StatBadgeProps) {
  return (
    <div className="text-center">
      <div
        className={`
        flex
        justify-center
        ${color}
        mb-1
      `}
      >
        {icon}
      </div>

      <div className="font-bold text-sm">
        {value}
      </div>

      <div className="text-xs text-slate-400">
        {label}
      </div>
    </div>
  );
}
