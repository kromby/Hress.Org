import { ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import axios from "axios";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../context/auth";
import { EventItem } from "../types/event";
import { clearEventsCache, eventsQueryKey, useEvents } from "./useEvents";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({
  get: () => "http://localhost:7072",
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;

const publicEvent: EventItem = {
  id: 1,
  name: "Opinn viðburður",
  date: "2026-11-20T20:00:00",
  startTimeString: "20:00",
  isPublic: true,
};

const privateEvent: EventItem = {
  id: 2,
  name: "Lokaður viðburður",
  date: "2026-11-21T19:00:00",
  startTimeString: "19:00",
};

const createSetup = (initialToken?: string) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const state = {
    authTokens: initialToken ? { token: initialToken } : undefined,
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <AuthContext.Provider
        value={{ authTokens: state.authTokens, setAuthTokens: jest.fn() }}
      >
        {children}
      </AuthContext.Provider>
    </QueryClientProvider>
  );
  return { client, state, wrapper };
};

describe("useEvents", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("fetches /api/events without auth header when logged out", async () => {
    mockedAxios.get.mockResolvedValue({ data: [publicEvent] });
    const { wrapper } = createSetup();

    const { result } = renderHook(() => useEvents(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockedAxios.get).toHaveBeenCalledWith(
      "http://localhost:7072/api/events"
    );
    expect(result.current.data).toEqual([publicEvent]);
  });

  it("sends X-Custom-Authorization when logged in", async () => {
    mockedAxios.get.mockResolvedValue({ data: [publicEvent, privateEvent] });
    const { wrapper } = createSetup("secret-jwt");

    const { result } = renderHook(() => useEvents(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockedAxios.get).toHaveBeenCalledWith(
      "http://localhost:7072/api/events",
      { headers: { "X-Custom-Authorization": "token secret-jwt" } }
    );
    expect(result.current.data).toEqual([publicEvent, privateEvent]);
  });

  it("passes includeNotShown=true when requested", async () => {
    mockedAxios.get.mockResolvedValue({ data: [publicEvent] });
    const { wrapper } = createSetup("secret-jwt");

    const { result } = renderHook(() => useEvents({ includeNotShown: true }), {
      wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockedAxios.get).toHaveBeenCalledWith(
      "http://localhost:7072/api/events?includeNotShown=true",
      { headers: { "X-Custom-Authorization": "token secret-jwt" } }
    );
  });

  it("refetches and does not reuse cached events across login and logout", async () => {
    mockedAxios.get
      .mockResolvedValueOnce({ data: [publicEvent] })
      .mockResolvedValueOnce({ data: [publicEvent, privateEvent] })
      .mockResolvedValueOnce({ data: [publicEvent] });

    const { client, state, wrapper } = createSetup();

    const { result, rerender } = renderHook(() => useEvents(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([publicEvent]));

    // Log in: private events appear via a fresh authenticated request.
    state.authTokens = { token: "jwt-1" };
    rerender();
    await waitFor(() =>
      expect(result.current.data).toEqual([publicEvent, privateEvent])
    );
    expect(mockedAxios.get).toHaveBeenNthCalledWith(
      2,
      "http://localhost:7072/api/events",
      { headers: { "X-Custom-Authorization": "token jwt-1" } }
    );

    // Log out: private events disappear and are not kept in cache.
    state.authTokens = undefined;
    rerender();
    await waitFor(() => expect(result.current.data).toEqual([publicEvent]));
    expect(mockedAxios.get).toHaveBeenNthCalledWith(
      3,
      "http://localhost:7072/api/events"
    );
    expect(client.getQueryData(eventsQueryKey(false, "jwt-1"))).toBeUndefined();
  });

  it("does not fetch when enabled is false", () => {
    const { wrapper } = createSetup("secret-jwt");

    renderHook(() => useEvents({ includeNotShown: true, enabled: false }), {
      wrapper,
    });

    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  it("clearEventsCache removes cached event queries", () => {
    const client = new QueryClient();
    client.setQueryData(eventsQueryKey(false, "jwt-1"), [privateEvent]);
    client.setQueryData(eventsQueryKey(true, "jwt-1"), [privateEvent]);

    clearEventsCache(client);

    expect(client.getQueryData(eventsQueryKey(false, "jwt-1"))).toBeUndefined();
    expect(client.getQueryData(eventsQueryKey(true, "jwt-1"))).toBeUndefined();
  });
});
