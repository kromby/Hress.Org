import type { Mocked } from "vitest";
import { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import axios from "axios";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../context/auth";
import { EventDetail, SaveEventRequest } from "../types/event";
import { eventDetailQueryKey } from "./useEvent";
import { useUpdateEvent } from "./useUpdateEvent";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedAxios = axios as Mocked<typeof axios>;

const sampleRequest: SaveEventRequest = {
  name: "Breyttur viðburður",
  description: "Ný lýsing",
  location: "Nýr staður",
  link: "/hardhead/251",
  date: "2026-11-25T19:30:00",
  daysShownBefore: 10,
  connectedTo: null,
};

const sampleResponse: EventDetail = {
  id: 42,
  name: "Breyttur viðburður",
  description: "Ný lýsing",
  location: "Nýr staður",
  link: "/hardhead/251",
  date: "2026-11-25T19:30:00",
  startTimeString: "19:30",
  shownFrom: "2026-11-15T00:00:00",
  insertedBy: 2630,
};

describe("useUpdateEvent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends PUT /api/events/{id} with X-Custom-Authorization and invalidates event queries", async () => {
    mockedAxios.put.mockResolvedValue({ data: sampleResponse });
    const client = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(client, "invalidateQueries");

    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <AuthContext.Provider
          value={{ authTokens: { token: "jwt-456" }, setAuthTokens: vi.fn() }}
        >
          {children}
        </AuthContext.Provider>
      </QueryClientProvider>
    );

    const { result } = renderHook(() => useUpdateEvent(42), { wrapper });

    let updated: EventDetail | undefined;
    await act(async () => {
      updated = await result.current.mutateAsync(sampleRequest);
    });

    expect(updated).toEqual(sampleResponse);
    expect(mockedAxios.put).toHaveBeenCalledWith(
      "http://localhost:7072/api/events/42",
      sampleRequest,
      { headers: { "X-Custom-Authorization": "token jwt-456" } }
    );
    expect(client.getQueryData(eventDetailQueryKey(42, "jwt-456"))).toEqual(
      sampleResponse
    );
    await waitFor(() =>
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["events"] })
    );
  });
});
