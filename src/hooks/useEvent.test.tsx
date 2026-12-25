import { ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import axios from "axios";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../context/auth";
import { EventDetail } from "../types/event";
import { useEvent } from "./useEvent";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({
  get: () => "http://localhost:7072",
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;

const sampleEvent: EventDetail = {
  id: 42,
  name: "Harðhaus #250",
  description: "Gaman saman",
  location: "Bláskógar 3",
  link: "/hardhead/250",
  date: "2026-11-20T20:00:00",
  startTimeString: "20:00",
  isPublic: true,
  shownFrom: "2026-11-14T00:00:00",
  insertedBy: 2630,
};

const createWrapper = (token?: string) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <AuthContext.Provider
        value={{
          authTokens: token ? { token } : undefined,
          setAuthTokens: jest.fn(),
        }}
      >
        {children}
      </AuthContext.Provider>
    </QueryClientProvider>
  );
};

describe("useEvent", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("fetches GET /api/events/{id} with auth header for a valid positive integer id", async () => {
    mockedAxios.get.mockResolvedValue({ data: sampleEvent });

    const { result } = renderHook(() => useEvent(42), {
      wrapper: createWrapper("jwt-abc"),
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockedAxios.get).toHaveBeenCalledWith(
      "http://localhost:7072/api/events/42",
      { headers: { "X-Custom-Authorization": "token jwt-abc" } }
    );
    expect(result.current.data).toEqual(sampleEvent);
  });

  it("does not fetch when id is missing, non-positive, non-integer, or user is logged out", () => {
    renderHook(() => useEvent(undefined), {
      wrapper: createWrapper("jwt-abc"),
    });
    renderHook(() => useEvent(0), { wrapper: createWrapper("jwt-abc") });
    renderHook(() => useEvent(-3), { wrapper: createWrapper("jwt-abc") });
    renderHook(() => useEvent(1.5), { wrapper: createWrapper("jwt-abc") });
    renderHook(() => useEvent(42), { wrapper: createWrapper(undefined) });

    expect(mockedAxios.get).not.toHaveBeenCalled();
  });
});
