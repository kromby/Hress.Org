import type { Mocked } from "vitest";
import { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import axios from "axios";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../context/auth";
import { EventDetail, SaveEventRequest } from "../types/event";
import { eventDetailQueryKey } from "./useEvent";
import { useCreateEvent } from "./useCreateEvent";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedAxios = axios as Mocked<typeof axios>;

const sampleRequest: SaveEventRequest = {
  name: "Harðhaus #250",
  description: "Hittumst stundvíslega",
  location: "Bláskógar 3",
  link: "/hardhead/250",
  date: "2026-11-20T20:00:00",
  daysShownBefore: 6,
  connectedTo: null,
};

const sampleResponse: EventDetail = {
  id: 42,
  name: "Harðhaus #250",
  description: "Hittumst stundvíslega",
  location: "Bláskógar 3",
  link: "/hardhead/250",
  date: "2026-11-20T20:00:00",
  startTimeString: "20:00",
  shownFrom: "2026-11-14T00:00:00",
  insertedBy: 2630,
};

describe("useCreateEvent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("posts the event with X-Custom-Authorization and invalidates event queries", async () => {
    mockedAxios.post.mockResolvedValue({ data: sampleResponse });
    const client = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");

    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <AuthContext.Provider
          value={{ authTokens: { token: "jwt-123" }, setAuthTokens: vi.fn() }}
        >
          {children}
        </AuthContext.Provider>
      </QueryClientProvider>
    );

    const { result } = renderHook(() => useCreateEvent(), { wrapper });

    let created: EventDetail | undefined;
    await act(async () => {
      created = await result.current.mutateAsync(sampleRequest);
    });

    expect(created).toEqual(sampleResponse);
    expect(mockedAxios.post).toHaveBeenCalledWith(
      "http://localhost:7072/api/events",
      sampleRequest,
      { headers: { "X-Custom-Authorization": "token jwt-123" } }
    );
    expect(client.getQueryData(eventDetailQueryKey(42, "jwt-123"))).toEqual(
      sampleResponse
    );
    await waitFor(() =>
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["events"] })
    );
  });
});
