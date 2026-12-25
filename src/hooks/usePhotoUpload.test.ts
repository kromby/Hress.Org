import { act, renderHook } from "@testing-library/react";
import { usePhotoUpload } from "./usePhotoUpload";

const photo = new File(["x"], "a.jpg", { type: "image/jpeg" });

describe("usePhotoUpload", () => {
  it("uploads a photo once, also when it's saved again", async () => {
    const upload = jest.fn().mockResolvedValue(77);
    const { result } = renderHook(() => usePhotoUpload("test", upload));
    act(() => result.current.changePhoto(photo));

    for (const attempt of [1, 2]) {
      await act(async () => {
        expect([attempt, await result.current.savePhoto("a")]).toEqual([
          attempt,
          77,
        ]);
      });
    }

    expect(upload).toHaveBeenCalledTimes(1);
  });

  it("forgets a photo that is removed while it's uploading", async () => {
    let finish: (imageID: number) => void = () => undefined;
    const upload = jest
      .fn()
      .mockReturnValueOnce(
        new Promise<number>((resolve) => {
          finish = resolve;
        })
      )
      .mockResolvedValue(78);
    const { result } = renderHook(() => usePhotoUpload("test", upload));
    act(() => result.current.changePhoto(photo));

    await act(async () => {
      const saving = result.current.savePhoto("a");
      result.current.changePhoto(null);
      finish(77);
      await saving;
    });

    await act(async () => {
      expect(await result.current.savePhoto("a")).toBeUndefined();
    });
    // Another photo is uploaded, instead of using the removed one.
    act(() => result.current.changePhoto(photo));
    await act(async () => {
      expect(await result.current.savePhoto("a")).toBe(78);
    });
  });
});
