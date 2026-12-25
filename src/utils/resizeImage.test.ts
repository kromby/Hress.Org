import { fitWithin, resizeImage } from "./resizeImage";

describe("fitWithin", () => {
  it("shrinks a landscape photo to 1600 px wide", () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
  });

  it("shrinks a portrait photo to 1600 px high", () => {
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
  });

  it("shrinks a square photo on both sides", () => {
    expect(fitWithin(2000, 2000, 1600)).toEqual({ width: 1600, height: 1600 });
  });

  it("rounds the short side to whole pixels", () => {
    expect(fitWithin(3001, 2000, 1600)).toEqual({ width: 1600, height: 1066 });
  });

  it.each([
    [1600, 1200],
    [800, 600],
    [1200, 1600],
  ])("keeps %i x %i, which already fits", (width, height) => {
    expect(fitWithin(width, height, 1600)).toEqual({ width, height });
  });
});

describe("resizeImage", () => {
  it("returns the original file when the browser can't decode it", async () => {
    // jsdom has no createImageBitmap, like a browser that can't read the format.
    const file = new File(["x"], "can.heic", { type: "image/heic" });

    await expect(resizeImage(file)).resolves.toBe(file);
  });
});
