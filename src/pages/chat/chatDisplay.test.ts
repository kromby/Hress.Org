import { formatDate } from "./chatDisplay";

describe("formatDate", () => {
  // Chrome doesn't know Icelandic, and falls back to English.
  it("is in Icelandic whether or not the browser knows it", () => {
    const local = jest
      .spyOn(Date.prototype, "toLocaleDateString")
      .mockReturnValue("Jan 8, 2020");

    expect(formatDate("2020-01-08T12:00:00Z")).toBe("8. jan. 2020");
    expect(formatDate("2017-05-03T00:00:00Z")).toBe("3. maí 2017");

    local.mockRestore();
  });
});
