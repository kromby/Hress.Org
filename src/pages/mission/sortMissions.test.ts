import { Mission } from "../../types/mission";
import { sortMissions, SortKey } from "./sortMissions";

const mission = (number: number, values: Partial<Mission> = {}) =>
  ({ id: number, number, date: "2002-01-01T00:00:00", ...values }) as Mission;

const missions = [
  mission(1, {
    location: "Þórshöfn",
    date: "2002-09-15T00:00:00",
    commentCount: 2,
    averageRating: 7,
  }),
  mission(2, { location: "Akureyri", date: "2009-06-06T00:00:00" }),
  mission(3, {
    location: "Ísafjörður",
    date: "2000-01-01T00:00:00",
    commentCount: 1,
    averageRating: 5,
  }),
];

const numbers = (key: SortKey, ascending: boolean, list = missions) =>
  sortMissions(list, key, ascending).map(({ number }) => number);

// 2 has no comments and no rating, which counts as 0. Shop names are in Icelandic order.
it.each<[SortKey, number[]]>([
  ["number", [1, 2, 3]],
  ["location", [2, 3, 1]],
  ["date", [3, 1, 2]],
  ["commentCount", [2, 3, 1]],
  ["averageRating", [2, 3, 1]],
])("sorts by %s both ways", (key, ascending) => {
  expect(numbers(key, true)).toEqual(ascending);
  expect(numbers(key, false)).toEqual([...ascending].reverse());
});

it("puts the highest number first among equals, both ways", () => {
  const equals = [mission(1), mission(3), mission(2)];

  expect(numbers("averageRating", true, equals)).toEqual([3, 2, 1]);
  expect(numbers("averageRating", false, equals)).toEqual([3, 2, 1]);
});

it("leaves the original list as it was", () => {
  numbers("number", false);

  expect(missions.map(({ number }) => number)).toEqual([1, 2, 3]);
});
