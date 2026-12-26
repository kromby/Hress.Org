import { ageOn, formatBirthday } from "./birthday";

it.each([
  ["1978-12-28", "28. desember 1978"],
  ["1980-05-01", "1. maí 1980"],
])("formats %s as %s", (date, expected) => {
  expect(formatBirthday(date)).toBe(expected);
});

it.each([
  [new Date(2026, 11, 27), 47],
  [new Date(2026, 11, 28), 48],
  [new Date(2026, 11, 29), 48],
  [new Date(2027, 0, 1), 48],
])("gives the age on %s as %i", (today, expected) => {
  expect(ageOn("1978-12-28", today)).toBe(expected);
});
