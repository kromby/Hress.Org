import type { Mocked } from "vitest";
import { ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import axios from "axios";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../context/auth";
import { EventItem } from "../types/event";
import { clearEventsCache, eventsQueryKey, useEvents } from "./useEvents";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedAxios = axios as Mocked<typeof axios>;

const firstEvent: EventItem = {
  id: 1,
  name: "Fyrri viðburður",
  date: "2026-11-20T20:00:00",
  startTimeString: "20:00",
};

const secondEvent: EventItem = {
  id: 2,
  name: "Seinni viðburður",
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
        value={{ authTokens: state.authTokens, setAuthTokens: vi.fn() }}
      >
        {children}
      </AuthContext.Provider>
    </QueryClientProvider>
  );
  return { client, state, wrapper };
};

describe("useEvents", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not fetch when logged out", () => {
    const { wrapper } = createSetup();

    renderHook(() => useEvents(), { wrapper });

    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  it("sends X-Custom-Authorization when logged in", async () => {
    mockedAxios.get.mockResolvedValue({ data: [firstEvent, secondEvent] });
    const { wrapper } = createSetup("secret-jwt");

    const { result } = renderHook(() => useEvents(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockedAxios.get).toHaveBeenCalledWith(
      "http://localhost:7072/api/events",
      { headers: { "X-Custom-Authorization": "token secret-jwt" } }
    );
    expect(result.current.data).toEqual([firstEvent, secondEvent]);
  });

  it("passes includeNotShown=true when requested", async () => {
    mockedAxios.get.mockResolvedValue({ data: [firstEvent] });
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

  it("drops the events when the user logs out", async () => {
    mockedAxios.get.mockResolvedValue({ data: [firstEvent] });
    const { client, state, wrapper } = createSetup("jwt-1");
    const { result, rerender } = renderHook(() => useEvents(), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual([firstEvent]));

    state.authTokens = undefined;
    rerender();

    expect(result.current.data).toBeUndefined();
    await waitFor(() =>
      expect(
        client.getQueryData(eventsQueryKey(false, "jwt-1"))
      ).toBeUndefined()
    );
    expect(mockedAxios.get).toHaveBeenCalledTimes(1);
  });

  it("clearEventsCache removes cached event queries", () => {
    const client = new QueryClient();
    client.setQueryData(eventsQueryKey(false, "jwt-1"), [secondEvent]);
    client.setQueryData(eventsQueryKey(true, "jwt-1"), [secondEvent]);

    clearEventsCache(client);

    expect(client.getQueryData(eventsQueryKey(false, "jwt-1"))).toBeUndefined();
    expect(client.getQueryData(eventsQueryKey(true, "jwt-1"))).toBeUndefined();
  });
});
