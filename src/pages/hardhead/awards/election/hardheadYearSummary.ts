import { HardheadNight } from "../../../../types/hardheadNight";
import { WinnerEntity } from "../../../../types/winnerEntity";

export interface HardheadYearSummary {
  /** Nights the user hosted, in night order. Each night's movie is the one they picked. */
  hosted: HardheadNight[];
  /** Most nights in a row the user attended, hosting included. */
  longestStreak: number;
}

/** "/api/hardhead/42/users?minAttendance=8" → "/api/hardhead?parentID=42" */
export const nightsHrefFromUsersHref = (
  usersHref?: string
): string | undefined => {
  const match = usersHref?.match(/\/api\/hardhead\/(\d+)\/users/);
  return match ? `/api/hardhead?parentID=${match[1]}` : undefined;
};

const attended = (night: HardheadNight, userId: number) =>
  night.host?.id === userId ||
  (night.guests ?? []).some((guest) => guest.id === userId);

export const summarizeYear = (
  nights: HardheadNight[],
  userId: number
): HardheadYearSummary => {
  const ordered = [...nights].sort((a, b) => a.number - b.number);

  let longestStreak = 0;
  let current = 0;
  for (const night of ordered) {
    current = attended(night, userId) ? current + 1 : 0;
    longestStreak = Math.max(longestStreak, current);
  }

  return {
    hosted: ordered.filter((night) => night.host?.id === userId),
    longestStreak,
  };
};

/** Years the user won, oldest first. */
export const yearsWon = (winners: WinnerEntity[], userId: number): number[] =>
  winners
    .filter((winner) => winner.winnerUserId === userId)
    .map((winner) => winner.year)
    .sort((a, b) => a - b);
