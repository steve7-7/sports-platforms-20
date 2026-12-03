import { describe, expect, it } from "vitest";
import {
  mapMatch,
  mapStatus,
  parseScore,
  todayInTimezone,
  type HighlightlyMatch,
} from "../../shared/sports-core";

const fixture: HighlightlyMatch = {
  id: 489389,
  date: "2023-05-20T15:30:00.000Z",
  country: { code: "FR", name: "France", logo: "https://example.com/flags/FR.png" },
  homeTeam: { id: 553, name: "Montpellier", logo: "https://example.com/team/553.png" },
  awayTeam: { id: 554, name: "Lyon", logo: "https://example.com/team/554.png" },
  league: { id: 133, name: "Ligue 1", season: 2023 },
  state: { description: "Second half", clock: 67, score: { current: "3 - 1" } },
};

describe("parseScore", () => {
  it("parses the provider's 'Home - Away' string", () => {
    expect(parseScore("3 - 1")).toEqual([3, 1]);
    expect(parseScore("0 - 0")).toEqual([0, 0]);
    expect(parseScore("10 - 12")).toEqual([10, 12]);
  });

  it("falls back to 0 - 0 for missing or malformed scores", () => {
    expect(parseScore(undefined)).toEqual([0, 0]);
    expect(parseScore("")).toEqual([0, 0]);
    expect(parseScore("not started")).toEqual([0, 0]);
  });

  it("handles a single number", () => {
    expect(parseScore("2")).toEqual([2, 0]);
  });
});

describe("mapStatus", () => {
  it.each([
    ["First half", "live"],
    ["Second half", "live"],
    ["Extra time", "live"],
    ["Penalties", "live"],
    ["In progress", "live"],
    ["Half time", "halftime"],
    ["Finished", "finished"],
    ["Finished after penalties", "finished"],
    ["Finished after extra time", "finished"],
    ["Not started", "upcoming"],
    ["To be announced", "upcoming"],
    ["Postponed", "postponed"],
    ["Cancelled", "cancelled"],
    ["Abandoned", "cancelled"],
    ["Unknown", "unknown"],
  ])("maps %s -> %s", (input, expected) => {
    expect(mapStatus(input)).toBe(expected);
  });

  it("is whitespace and case insensitive", () => {
    expect(mapStatus("  second half ")).toBe("live");
    expect(mapStatus("HALF TIME")).toBe("halftime");
  });

  it("handles missing descriptions", () => {
    expect(mapStatus(undefined)).toBe("unknown");
    expect(mapStatus("")).toBe("unknown");
  });
});

describe("mapMatch", () => {
  it("normalises a live match into the UI shape", () => {
    const match = mapMatch(fixture);
    expect(match).toMatchObject({
      id: "489389",
      homeTeam: "Montpellier",
      awayTeam: "Lyon",
      homeScore: 3,
      awayScore: 1,
      minute: 67,
      status: "live",
      state: "Second half",
      league: "Ligue 1",
      leagueId: "133",
      season: 2023,
      homeTeamLogo: "https://example.com/team/553.png",
      homeTeamFlag: "https://example.com/flags/FR.png",
    });
    expect(match.time).toBe("15:30");
    expect(match.date).toBe("May 20");
  });

  it("formats kick-off in the requested timezone", () => {
    const match = mapMatch(fixture, "Africa/Nairobi");
    expect(match.time).toBe("18:30");
  });

  it("treats an upcoming match with no score safely", () => {
    const match = mapMatch({
      id: 1,
      homeTeam: { name: "A" },
      awayTeam: { name: "B" },
      state: { description: "Not started" },
    });
    expect(match).toMatchObject({ homeScore: 0, awayScore: 0, status: "upcoming", minute: 0 });
    expect(match.time).toBeUndefined();
  });

  it("never produces NaN scores", () => {
    const match = mapMatch({
      id: 2,
      homeTeam: { name: "A" },
      awayTeam: { name: "B" },
      state: { description: "Finished", score: { current: "-" } },
    });
    expect(Number.isNaN(match.homeScore)).toBe(false);
    expect(Number.isNaN(match.awayScore)).toBe(false);
  });

  it("creates a stable fallback id when the provider omits one", () => {
    const a = mapMatch({ homeTeam: { name: "A" }, awayTeam: { name: "B" }, date: "2026-12-03T10:00:00Z" });
    const b = mapMatch({ homeTeam: { name: "A" }, awayTeam: { name: "B" }, date: "2026-12-03T10:00:00Z" });
    expect(a.id).toBe(b.id);
    expect(a.id).toBeTruthy();
  });
});

describe("todayInTimezone", () => {
  it("returns a YYYY-MM-DD string", () => {
    expect(todayInTimezone("UTC", new Date("2026-12-03T23:30:00Z"))).toBe("2026-12-03");
  });

  it("rolls over with the timezone", () => {
    // 23:30 UTC on Dec 3 is already Dec 4 in Nairobi (UTC+3).
    expect(todayInTimezone("Africa/Nairobi", new Date("2026-12-03T23:30:00Z"))).toBe("2026-12-04");
  });

  it("falls back to UTC for an invalid timezone", () => {
    expect(todayInTimezone("Not/AZone", new Date("2026-12-03T10:00:00Z"))).toBe("2026-12-03");
  });
});
