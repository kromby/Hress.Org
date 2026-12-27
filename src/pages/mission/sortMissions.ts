import { Mission } from "../../types/mission";
import { compareIcelandic } from "../gang/utils/icelandicOrder";

export type SortKey =
  "number" | "location" | "date" | "commentCount" | "averageRating";

const compareBy = (key: SortKey, a: Mission, b: Mission): number => {
  if (key === "location") {
    return compareIcelandic(a.location ?? "", b.location ?? "");
  }
  if (key === "date") {
    return Date.parse(a.date) - Date.parse(b.date);
  }
  return (a[key] ?? 0) - (b[key] ?? 0);
};

/** A sorted copy. Among equals, the highest number always comes first. */
export const sortMissions = (
  missions: Mission[],
  key: SortKey,
  ascending: boolean
): Mission[] =>
  [...missions].sort(
    (a, b) =>
      (ascending ? compareBy(key, a, b) : compareBy(key, b, a)) ||
      b.number - a.number
  );
