import { act, renderHook, waitFor } from "@testing-library/react";
import axios from "axios";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode } from "react";
import {
  DuplicateBeerError,
  latestMessageKey,
  messagesKey,
  seasonBeersKey,
  useAddBeerToSeason,
  useBeerPermissions,
  useCatalogSearch,
  useCreateBeer,
  useBeerChat,
  useUpdateBeer,
} from "./useBeerApi";
import { useDebouncedValue } from "./useDebouncedValue";
import { AuthContext } from "../../../context/auth";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({
  get: () => "http://localhost:7072",
}));

describe("beer catalog hooks", () => {
  let queryClient: QueryClient;

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider
        value={{
          authTokens: { token: "fake-token" },
          setAuthTokens: jest.fn(),
        }}
      >
        {children}
      </AuthContext.Provider>
    </QueryClientProvider>
  );

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  });

  it("useCatalogSearch encodes the query", async () => {
    (axios.get as jest.Mock).mockResolvedValue({ data: [] });
    renderHook(() => useCatalogSearch("Jóla & Co"), { wrapper });

    await waitFor(() => expect(axios.get).toHaveBeenCalled());
    expect((axios.get as jest.Mock).mock.calls[0][0]).toMatch(
      /beer\/beers\?query=J%C3%B3la%20%26%20Co$/
    );
  });

  it("useCatalogSearch does not fetch for one character", async () => {
    renderHook(() => useCatalogSearch("J"), { wrapper });

    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(axios.get).not.toHaveBeenCalled();
  });

  it("useAddBeerToSeason posts the beer ID and refreshes the season list", async () => {
    (axios.post as jest.Mock).mockResolvedValue({ data: { id: "31696" } });
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useAddBeerToSeason("jolabjor-2026"), {
      wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync("31696");
    });

    expect(axios.post).toHaveBeenCalledWith(
      "http://localhost:7072/api/beer/seasons/jolabjor-2026/beers",
      { beerID: "31696" },
      expect.anything()
    );
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: seasonBeersKey("jolabjor-2026"),
      refetchType: "all",
    });
  });

  it("useCreateBeer posts the beer and refreshes the season list", async () => {
    (axios.post as jest.Mock).mockResolvedValue({ data: { id: "abc" } });
    const invalidate = jest.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useCreateBeer("jolabjor-2026"), {
      wrapper,
    });
    const input = {
      name: "Jóla Gull",
      producer: "Ölgerðin",
      country: "Ísland",
      alcoholPercentage: 5.4,
    };

    await act(async () => {
      await result.current.mutateAsync(input);
    });

    expect(axios.post).toHaveBeenCalledWith(
      "http://localhost:7072/api/beer/seasons/jolabjor-2026/beers",
      { beer: input },
      expect.anything()
    );
    expect(invalidate).toHaveBeenCalledWith({
      queryKey: seasonBeersKey("jolabjor-2026"),
      refetchType: "all",
    });
  });

  it("useCreateBeer turns a 409 duplicate into DuplicateBeerError", async () => {
    (axios.post as jest.Mock).mockRejectedValue({
      response: {
        status: 409,
        data: { duplicate: { id: "1", name: "Jóla Kaldi" } },
      },
    });
    const { result } = renderHook(() => useCreateBeer("s"), { wrapper });

    let error: unknown;
    await act(async () => {
      try {
        await result.current.mutateAsync({
          name: "Jóla Kaldi",
          producer: "p",
          country: "c",
          alcoholPercentage: 5,
        });
      } catch (e) {
        error = e;
      }
    });

    expect(error).toBeInstanceOf(DuplicateBeerError);
    expect((error as DuplicateBeerError).existing.id).toBe("1");
  });

  it("useCreateBeer passes other errors through", async () => {
    (axios.post as jest.Mock).mockRejectedValue({
      response: { status: 409, data: "Season 'x' is closed." },
    });
    const { result } = renderHook(() => useCreateBeer("s"), { wrapper });

    let error: unknown;
    await act(async () => {
      try {
        await result.current.mutateAsync({
          name: "n",
          producer: "p",
          country: "c",
          alcoholPercentage: 5,
        });
      } catch (e) {
        error = e;
      }
    });

    expect(error).toBeDefined();
    expect(error).not.toBeInstanceOf(DuplicateBeerError);
  });

  it("useBeerPermissions says an admin can edit beers", async () => {
    (axios.get as jest.Mock).mockResolvedValue({
      data: { canEditBeers: true },
    });
    const { result } = renderHook(() => useBeerPermissions(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ canEditBeers: true });
    expect(axios.get).toHaveBeenCalledWith(
      "http://localhost:7072/api/beer/permissions",
      { headers: { "X-Custom-Authorization": "token fake-token" } }
    );
  });

  it("useBeerPermissions says other members can't edit beers", async () => {
    (axios.get as jest.Mock).mockResolvedValue({
      data: { canEditBeers: false },
    });
    const { result } = renderHook(() => useBeerPermissions(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ canEditBeers: false });
  });

  it("useBeerPermissions treats an omitted flag as false", async () => {
    // The backend omits false values.
    (axios.get as jest.Mock).mockResolvedValue({ data: {} });
    const { result } = renderHook(() => useBeerPermissions(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ canEditBeers: false });
  });

  it("useBeerPermissions treats an error as no permission", async () => {
    (axios.get as jest.Mock).mockRejectedValue({ response: { status: 401 } });
    const { result } = renderHook(() => useBeerPermissions(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual({ canEditBeers: false });
  });

  describe("useUpdateBeer", () => {
    const input = {
      name: "Jóla Gull",
      producer: "Ölgerðin",
      country: "Ísland",
      alcoholPercentage: 5.4,
    };

    it("puts the beer and shows it in the season lists", async () => {
      const saved = { id: "b1", ...input };
      (axios.put as jest.Mock).mockResolvedValue({ data: saved });
      queryClient.setQueryData(["beer", "season", "current"], { id: "x" });
      queryClient.setQueryData(seasonBeersKey("jolabjor-2025"), []);
      queryClient.setQueryData(seasonBeersKey("jolabjor-2026"), [
        { beer: { id: "b1", name: "Old" }, myRating: 3 },
        { beer: { id: "b2", name: "Other" } },
      ]);
      const { result } = renderHook(() => useUpdateBeer("b1"), { wrapper });

      await act(async () => {
        await result.current.mutateAsync(input);
      });

      expect(axios.put).toHaveBeenCalledWith(
        "http://localhost:7072/api/beer/beers/b1",
        input,
        { headers: { "X-Custom-Authorization": "token fake-token" } }
      );
      expect(queryClient.getQueryData(seasonBeersKey("jolabjor-2026"))).toEqual(
        [{ beer: saved, myRating: 3 }, { beer: { id: "b2", name: "Other" } }]
      );
      // Every season's list is refreshed, but not the current season itself.
      expect(
        queryClient.getQueryState(seasonBeersKey("jolabjor-2026"))
          ?.isInvalidated
      ).toBe(true);
      expect(
        queryClient.getQueryState(seasonBeersKey("jolabjor-2025"))
          ?.isInvalidated
      ).toBe(true);
      expect(
        queryClient.getQueryState(["beer", "season", "current"])?.isInvalidated
      ).toBe(false);
    });

    it("turns a 409 duplicate into DuplicateBeerError", async () => {
      (axios.put as jest.Mock).mockRejectedValue({
        response: {
          status: 409,
          data: { duplicate: { id: "2", name: "Jóla Gull" } },
        },
      });
      const { result } = renderHook(() => useUpdateBeer("b1"), { wrapper });

      let error: unknown;
      await act(async () => {
        try {
          await result.current.mutateAsync(input);
        } catch (e) {
          error = e;
        }
      });

      expect(error).toBeInstanceOf(DuplicateBeerError);
      expect((error as DuplicateBeerError).existing.id).toBe("2");
    });

    it("passes other errors through", async () => {
      (axios.put as jest.Mock).mockRejectedValue({ response: { status: 403 } });
      const { result } = renderHook(() => useUpdateBeer("b1"), { wrapper });

      let error: unknown;
      await act(async () => {
        try {
          await result.current.mutateAsync(input);
        } catch (e) {
          error = e;
        }
      });

      expect(error).toEqual({ response: { status: 403 } });
    });
  });

  describe("useBeerChat", () => {
    // The chat is refetched after each change. An answer would clear isInvalidated.
    beforeEach(() => {
      (axios.get as jest.Mock).mockReturnValue(new Promise(() => undefined));
    });

    it("postMessage posts the message and invalidates messages, latestMessage and seasonBeers", async () => {
      const created = {
        id: 3,
        userID: 7,
        username: "kromby",
        text: "Góður bjór",
        created: "2026-11-04T20:15:00Z",
      };
      (axios.post as jest.Mock).mockResolvedValue({ data: created });
      queryClient.setQueryData(messagesKey("jolabjor-2026", "b1"), []);
      queryClient.setQueryData(latestMessageKey("jolabjor-2026"), null);
      queryClient.setQueryData(seasonBeersKey("jolabjor-2026"), []);
      const { result } = renderHook(
        () => useBeerChat("jolabjor-2026", "b1").postMessage,
        { wrapper }
      );

      await act(async () => {
        await result.current.mutateAsync({ text: "Góður bjór" });
      });

      expect(
        queryClient.getQueryState(messagesKey("jolabjor-2026", "b1"))
          ?.isInvalidated
      ).toBe(true);
      expect(
        queryClient.getQueryState(latestMessageKey("jolabjor-2026"))
          ?.isInvalidated
      ).toBe(true);
      expect(
        queryClient.getQueryState(seasonBeersKey("jolabjor-2026"))
          ?.isInvalidated
      ).toBe(true);
    });

    it("editMessage puts the text, updates the cache and invalidates latestMessage", async () => {
      const existing = [
        {
          id: 1,
          userID: 7,
          username: "kromby",
          text: "Gamall",
          created: "2026-11-04T20:15:00Z",
        },
        {
          id: 2,
          userID: 8,
          username: "gummi",
          text: "Annar",
          created: "2026-11-04T20:16:00Z",
        },
      ];
      const updated = {
        ...existing[0],
        text: "Nýr",
        edited: "2026-11-04T20:20:00Z",
      };
      (axios.put as jest.Mock).mockResolvedValue({ data: updated });
      queryClient.setQueryData(messagesKey("jolabjor-2026", "b1"), existing);
      queryClient.setQueryData(latestMessageKey("jolabjor-2026"), null);
      queryClient.setQueryData(seasonBeersKey("jolabjor-2026"), []);
      const { result } = renderHook(
        () => useBeerChat("jolabjor-2026", "b1").editMessage,
        { wrapper }
      );

      await act(async () => {
        await result.current.mutateAsync({
          messageID: 1,
          text: "Nýr",
          imageID: null,
        });
      });

      expect(axios.put).toHaveBeenCalledWith(
        "http://localhost:7072/api/beer/seasons/jolabjor-2026/beers/b1/messages/1",
        { text: "Nýr", imageID: null },
        { headers: { "X-Custom-Authorization": "token fake-token" } }
      );
      expect(
        queryClient.getQueryData(messagesKey("jolabjor-2026", "b1"))
      ).toEqual([updated, existing[1]]);
      expect(
        queryClient.getQueryState(messagesKey("jolabjor-2026", "b1"))
          ?.isInvalidated
      ).toBe(true);
      expect(
        queryClient.getQueryState(latestMessageKey("jolabjor-2026"))
          ?.isInvalidated
      ).toBe(true);
      // The number of messages hasn't changed.
      expect(
        queryClient.getQueryState(seasonBeersKey("jolabjor-2026"))
          ?.isInvalidated
      ).toBe(false);
    });

    it("deleteMessage deletes the message, removes it from cache and refreshes counts", async () => {
      const existing = [
        {
          id: 1,
          userID: 7,
          username: "kromby",
          text: "Eyða",
          created: "2026-11-04T20:15:00Z",
        },
        {
          id: 2,
          userID: 8,
          username: "gummi",
          text: "Halda",
          created: "2026-11-04T20:16:00Z",
        },
      ];
      (axios.delete as jest.Mock).mockResolvedValue({ status: 204 });
      queryClient.setQueryData(messagesKey("jolabjor-2026", "b1"), existing);
      queryClient.setQueryData(latestMessageKey("jolabjor-2026"), null);
      queryClient.setQueryData(seasonBeersKey("jolabjor-2026"), []);
      const { result } = renderHook(
        () => useBeerChat("jolabjor-2026", "b1").deleteMessage,
        { wrapper }
      );

      await act(async () => {
        await result.current.mutateAsync(1);
      });

      expect(axios.delete).toHaveBeenCalledWith(
        "http://localhost:7072/api/beer/seasons/jolabjor-2026/beers/b1/messages/1",
        { headers: { "X-Custom-Authorization": "token fake-token" } }
      );
      expect(
        queryClient.getQueryData(messagesKey("jolabjor-2026", "b1"))
      ).toEqual([existing[1]]);
      expect(
        queryClient.getQueryState(messagesKey("jolabjor-2026", "b1"))
          ?.isInvalidated
      ).toBe(true);
      expect(
        queryClient.getQueryState(latestMessageKey("jolabjor-2026"))
          ?.isInvalidated
      ).toBe(true);
      expect(
        queryClient.getQueryState(seasonBeersKey("jolabjor-2026"))
          ?.isInvalidated
      ).toBe(true);
    });
  });

  it("useDebouncedValue only updates after the delay", () => {
    jest.useFakeTimers();
    try {
      const { result, rerender } = renderHook(
        ({ value }) => useDebouncedValue(value, 300),
        { initialProps: { value: "a" } }
      );
      rerender({ value: "ab" });

      act(() => {
        jest.advanceTimersByTime(299);
      });
      expect(result.current).toBe("a");

      act(() => {
        jest.advanceTimersByTime(1);
      });
      expect(result.current).toBe("ab");
    } finally {
      jest.useRealTimers();
    }
  });
});
