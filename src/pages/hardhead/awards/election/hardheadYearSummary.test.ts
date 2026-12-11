import { HardheadNight } from "../../../../types/hardheadNight";
import { WinnerEntity } from "../../../../types/winnerEntity";
import {
  nightsHrefFromUsersHref,
  summarizeYear,
  yearsWon,
} from "./hardheadYearSummary";

const user = (id: number) => ({ id, href: "", username: `u${id}` });

const night = (
  number: number,
  hostId: number,
  guestIds: number[],
  movieName?: string
): HardheadNight =>
  ({
    id: 1000 + number,
    number,
    date: `2026-${String(number).padStart(2, "0")}-15T00:00:00`,
    host: user(hostId),
    guests: guestIds.map(user),
    movie: movieName ? { id: 2000 + number, name: movieName } : undefined,
  }) as HardheadNight;

describe("nightsHrefFromUsersHref", () => {
  it("builds the year's nights href from the users href", () => {
    expect(
      nightsHrefFromUsersHref("/api/hardhead/42/users?minAttendance=8")
    ).toBe("/api/hardhead?parentID=42");
  });

  it("returns undefined for an unknown href", () => {
    expect(nightsHrefFromUsersHref()).toBeUndefined();
    expect(nightsHrefFromUsersHref("/api/something")).toBeUndefined();
  });
});

describe("summarizeYear", () => {
  it("lists hosted nights in order with their movies", () => {
    const nights = [
      night(5, 1, [2], "Commando"),
      night(2, 1, [2], "Rambo"),
      night(3, 2, [1], "Cobra"),
    ];

    const summary = summarizeYear(nights, 1);

    expect(summary.hosted.map((n) => n.movie?.name)).toEqual([
      "Rambo",
      "Commando",
    ]);
  });

  it("counts hosting as attending when finding the longest streak", () => {
    const nights = [
      night(1, 2, [1]),
      night(2, 1, []),
      night(3, 2, [1]),
      night(4, 2, []),
      night(5, 2, [1]),
      night(6, 2, [1]),
    ];

    expect(summarizeYear(nights, 1).longestStreak).toBe(3);
  });

  it("sorts nights by number before counting the streak", () => {
    const nights = [night(3, 2, [1]), night(1, 2, [1]), night(2, 2, [1])];

    expect(summarizeYear(nights, 1).longestStreak).toBe(3);
  });

  it("returns zeros for a user who never attended", () => {
    const summary = summarizeYear([night(1, 2, [3])], 1);

    expect(summary).toEqual({ hosted: [], longestStreak: 0 });
  });
});

describe("yearsWon", () => {
  const win = (userId: number, year: number) =>
    ({ winnerUserId: userId, year, position: 1 }) as WinnerEntity;

  it("lists the user's winning years oldest first", () => {
    const winners = [win(1, 2023), win(2, 2021), win(1, 2019)];

    expect(yearsWon(winners, 1)).toEqual([2019, 2023]);
  });

  it("returns an empty list for a user who never won", () => {
    expect(yearsWon([win(2, 2021)], 1)).toEqual([]);
  });
});
