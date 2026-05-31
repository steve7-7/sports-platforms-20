interface FormBadgeProps {
  result: "W" | "D" | "L";
}

export default function FormBadge({
  result,
}: FormBadgeProps) {
  const colors = {
    W: "bg-green-500",
    D: "bg-yellow-500",
    L: "bg-red-500",
  };

  return (
    <div
      className={`
      ${colors[result]}
      w-7
      h-7
      rounded-full
      flex
      items-center
      justify-center
      text-xs
      font-bold
      text-black
    `}
    >
      {result}
    </div>
  );
}
