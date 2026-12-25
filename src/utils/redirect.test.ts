import { redirect } from "./redirect";

it("keeps the first of two redirects, but allows a later one", () => {
  const original = window.location;
  const replace = jest.fn();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: { replace },
  });
  const now = jest.spyOn(Date, "now").mockReturnValue(10000);

  redirect("https://auth.test/logout");
  redirect("https://auth.test/api/authorize");
  expect(replace.mock.calls).toEqual([["https://auth.test/logout"]]);

  now.mockReturnValue(13000);
  redirect("https://auth.test/api/authorize");
  expect(replace).toHaveBeenCalledTimes(2);

  now.mockRestore();
  Object.defineProperty(window, "location", {
    configurable: true,
    value: original,
  });
});
