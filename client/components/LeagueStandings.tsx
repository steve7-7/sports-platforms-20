import { motion } from "framer-motion";
import FormBadge from "./FormBadge";

interface StandingsTeam {
  position: number;
  team: string;
  logo: string;
  played: number;
  won: number;
  draw: number;
  lost: number;
  gf: number;
  ga: number;
  pts: number;
  form: ("W" | "D" | "L")[];
}

const standings: StandingsTeam[] = [
  {
    position: 1,
    team: "Arsenal",
    logo: "🔴",
    played: 38,
    won: 28,
    draw: 5,
    lost: 5,
    gf: 84,
    ga: 32,
    pts: 89,
    form: ["W", "W", "W", "D", "W"],
  },
  {
    position: 2,
    team: "Manchester City",
    logo: "🔵",
    played: 38,
    won: 27,
    draw: 4,
    lost: 7,
    gf: 92,
    ga: 35,
    pts: 85,
    form: ["W", "L", "W", "W", "W"],
  },
  {
    position: 3,
    team: "Liverpool",
    logo: "🔴",
    played: 38,
    won: 24,
    draw: 7,
    lost: 7,
    gf: 81,
    ga: 39,
    pts: 79,
    form: ["W", "D", "W", "L", "W"],
  },
  {
    position: 4,
    team: "Chelsea",
    logo: "🔵",
    played: 38,
    won: 22,
    draw: 6,
    lost: 10,
    gf: 78,
    ga: 45,
    pts: 72,
    form: ["D", "W", "W", "W", "D"],
  },
  {
    position: 5,
    team: "Tottenham",
    logo: "⚪",
    played: 38,
    won: 20,
    draw: 8,
    lost: 10,
    gf: 75,
    ga: 48,
    pts: 68,
    form: ["W", "W", "L", "W", "D"],
  },
];

export default function LeagueStandings() {
  return (
    <section className="bg-slate-900/50 rounded-3xl border border-slate-800 overflow-hidden">
      <div className="p-8 border-b border-slate-800">
        <h2 className="text-3xl font-black">
          Premier League Standings
        </h2>
        <p className="text-slate-400 mt-2">
          Season 2025/26
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px]">
          <thead>
            <tr className="bg-slate-950/50">
              <th className="p-4 text-left text-sm font-semibold">#</th>
              <th className="p-4 text-left text-sm font-semibold">Club</th>
              <th className="p-4 text-center text-sm font-semibold">P</th>
              <th className="p-4 text-center text-sm font-semibold">W</th>
              <th className="p-4 text-center text-sm font-semibold">D</th>
              <th className="p-4 text-center text-sm font-semibold">L</th>
              <th className="p-4 text-center text-sm font-semibold">GF</th>
              <th className="p-4 text-center text-sm font-semibold">GA</th>
              <th className="p-4 text-center text-sm font-semibold">GD</th>
              <th className="p-4 text-center text-sm font-semibold">PTS</th>
              <th className="p-4 text-center text-sm font-semibold">Form</th>
            </tr>
          </thead>

          <tbody>
            {standings.map((team) => (
              <motion.tr
                key={team.position}
                whileHover={{
                  backgroundColor:
                    "rgba(255,255,255,0.03)",
                }}
                className="border-b border-slate-800 transition"
              >
                <td className="p-4 font-bold text-sm">
                  {team.position}
                </td>

                <td className="p-4">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">
                      {team.logo}
                    </span>

                    <span className="text-sm font-medium">
                      {team.team}
                    </span>
                  </div>
                </td>

                <td className="p-4 text-center text-sm">
                  {team.played}
                </td>
                <td className="p-4 text-center text-sm text-green-400 font-semibold">
                  {team.won}
                </td>
                <td className="p-4 text-center text-sm text-yellow-400 font-semibold">
                  {team.draw}
                </td>
                <td className="p-4 text-center text-sm text-red-400 font-semibold">
                  {team.lost}
                </td>
                <td className="p-4 text-center text-sm">
                  {team.gf}
                </td>
                <td className="p-4 text-center text-sm">
                  {team.ga}
                </td>
                <td className="p-4 text-center text-sm font-semibold">
                  {team.gf - team.ga > 0 ? "+" : ""}
                  {team.gf - team.ga}
                </td>

                <td className="p-4 text-center font-bold text-cyan-400 text-sm">
                  {team.pts}
                </td>

                <td className="p-4">
                  <div className="flex gap-1 justify-center">
                    {team.form.map(
                      (result, index) => (
                        <FormBadge
                          key={index}
                          result={result}
                        />
                      )
                    )}
                  </div>
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
