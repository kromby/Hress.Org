import { toValidDate } from "./validDate";

describe("toValidDate", () => {
  it("keeps a valid Date", () => {
    const date = new Date(2026, 11, 18, 20, 0);
    expect(toValidDate(date)).toBe(date);
  });

  it("parses an ISO date string", () => {
    expect(toValidDate("2026-12-18T20:00:00")).toEqual(
      new Date(2026, 11, 18, 20, 0)
    );
  });

  it("returns null for an Invalid Date", () => {
    expect(toValidDate(new Date("not a date"))).toBeNull();
  });

  it.each([undefined, null, "", "garbage", {}])(
    "returns null for %p",
    (value) => {
      expect(toValidDate(value)).toBeNull();
    }
  );
});
