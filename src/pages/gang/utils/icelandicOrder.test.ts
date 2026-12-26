import { compareIcelandic } from "./icelandicOrder";

it("puts names in Icelandic order", () => {
  const names = [
    "Þór",
    "Ada",
    "Örn",
    "Zak",
    "Ási",
    "3po",
    "Atli",
    "Ægir",
    "At",
  ];
  expect(names.sort(compareIcelandic)).toEqual([
    "3po",
    "Ada",
    "At",
    "Atli",
    "Ási",
    "Zak",
    "Þór",
    "Ægir",
    "Örn",
  ]);
});

it("ignores upper case and foreign accents", () => {
  expect(compareIcelandic("KROMBY", "kromby")).toBe(0);
  expect(["Vala", "Über", "Una"].sort(compareIcelandic)).toEqual([
    "Über",
    "Una",
    "Vala",
  ]);
});
