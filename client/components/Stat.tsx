interface StatProps {
  title: string;
  value: string;
  icon?: React.ReactNode;
}

export default function Stat({
  title,
  value,
  icon,
}: StatProps) {
  return (
    <div className="bg-slate-800/50 rounded-lg p-4 text-center">
      {icon && (
        <div className="mb-2 flex justify-center">
          {icon}
        </div>
      )}
      <p className="text-sm text-slate-400 mb-1">
        {title}
      </p>
      <p className="text-2xl font-bold text-cyan-400">
        {value}
      </p>
    </div>
  );
}
