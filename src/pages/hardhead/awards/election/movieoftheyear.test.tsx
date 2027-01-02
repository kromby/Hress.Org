import type { Mock } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import axios, { AxiosError } from "axios";
import { AuthContext } from "../../../../context/auth";
import { isTransientNetworkError } from "../../../../hooks/hardhead/useHardhead";
import MovieOfTheYear from "./movieoftheyear";
import NightOfTheYear from "./nightoftheyear";
import TwentyYearOldMovie from "./twentyyearoldmovie";

vi.mock("axios", async () => {
  const actual = await vi.importActual<typeof import("axios")>("axios");
  const get = vi.fn();
  const post = vi.fn();
  return {
    ...actual,
    default: {
      ...actual.default,
      get,
      post,
      isAxiosError: actual.isAxiosError,
      isCancel: actual.isCancel,
    },
    get,
    post,
    isAxiosError: actual.isAxiosError,
    isCancel: actual.isCancel,
  };
});

vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedGet = axios.get as Mock;
const mockedPost = axios.post as Mock;

const sampleNight = {
  id: 5461,
  name: "Harðhaus #300",
  date: "2026-06-01T20:00:00",
  dateString: "1. júní 2026",
  number: 300,
  guestCount: 8,
  host: { id: 1, username: "gestgjafi" },
  guests: [{ id: 2, username: "gestur1" }],
  year: { id: 42, href: "/api/hardhead/42" },
  ratings: {
    readonly: false,
    ratings: [
      { code: "REP_C_RTNG", name: "Einkunn", myRating: 4 },
      { code: "REP_C_MRTNG", name: "Einkunn myndar", myRating: 3 },
    ],
  },
};

const createClient = () =>
  new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });

const wrap = (ui: React.ReactElement, queryClient?: QueryClient) => {
  const client = queryClient ?? createClient();
  return {
    client,
    ...render(
      <QueryClientProvider client={client}>
        <AuthContext.Provider
          value={{ authTokens: { token: "abc" }, setAuthTokens: vi.fn() }}
        >
          <MemoryRouter>{ui}</MemoryRouter>
        </AuthContext.Provider>
      </QueryClientProvider>
    ),
  };
};

describe("isTransientNetworkError", () => {
  it("returns false for cancelled requests", () => {
    const canceled = new AxiosError("canceled", "ERR_CANCELED");
    expect(isTransientNetworkError(canceled)).toBe(false);
  });

  it("returns true for timeout errors", () => {
    const timeout = new AxiosError("timeout exceeded", "ECONNABORTED");
    expect(isTransientNetworkError(timeout)).toBe(true);
  });
});

describe("MovieOfTheYear", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders nights using preloaded ratings without per-night ratings calls", async () => {
    mockedGet.mockResolvedValueOnce({ data: [sampleNight] });

    wrap(
      <MovieOfTheYear
        ID={361}
        Name="Mynd ársins"
        Href="/api/hardhead?parentID=42"
        onSubmit={vi.fn()}
      />
    );

    expect(await screen.findByText("Harðhaus #300")).toBeInTheDocument();
    expect(mockedGet).toHaveBeenCalledTimes(1);
    expect(mockedGet).toHaveBeenCalledWith(
      "http://localhost:7072/api/hardhead?parentID=42"
    );
  });

  it("retries transient timeout errors and renders when a retry succeeds", async () => {
    const timeoutError = new AxiosError("timeout exceeded", "ECONNABORTED");
    mockedGet
      .mockRejectedValueOnce(timeoutError)
      .mockResolvedValueOnce({ data: [sampleNight] });

    wrap(
      <MovieOfTheYear
        ID={361}
        Name="Mynd ársins"
        Href="/api/hardhead?parentID=42"
        onSubmit={vi.fn()}
      />
    );

    expect(await screen.findByText("Harðhaus #300")).toBeInTheDocument();
    expect(mockedGet).toHaveBeenCalledTimes(2);
  });

  it("shows an error with retry and disables submit when loading fails", async () => {
    const timeoutError = new AxiosError("timeout exceeded", "ECONNABORTED");
    mockedGet
      .mockRejectedValueOnce(timeoutError)
      .mockRejectedValueOnce(timeoutError)
      .mockRejectedValueOnce(timeoutError)
      .mockResolvedValueOnce({ data: [sampleNight] });

    wrap(
      <MovieOfTheYear
        ID={361}
        Name="Mynd ársins"
        Href="/api/hardhead?parentID=42"
        onSubmit={vi.fn()}
      />
    );

    expect(
      await screen.findByText("Ekki tókst að sækja myndir")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Ljúka (Mynd ársins)" })
    ).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Reyna aftur" }));

    expect(await screen.findByText("Harðhaus #300")).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Ljúka (Mynd ársins)" })
      ).toBeEnabled()
    );
  });

  it("persists a newly saved rating in the nights cache across remount", async () => {
    const updatedRatings = {
      readonly: false,
      ratings: [
        { code: "REP_C_RTNG", name: "Einkunn", myRating: 4 },
        { code: "REP_C_MRTNG", name: "Einkunn myndar", myRating: 5 },
      ],
    };

    mockedGet.mockImplementation((url: string) => {
      if (url.endsWith("/api/hardhead?parentID=42")) {
        return Promise.resolve({ data: [sampleNight] });
      }
      if (url.endsWith("/api/hardhead/5461/ratings")) {
        return Promise.resolve({ data: updatedRatings });
      }
      return Promise.reject(new Error(`Unexpected url: ${url}`));
    });
    mockedPost.mockResolvedValueOnce({ status: 201 });

    const { client, container, unmount } = wrap(
      <MovieOfTheYear
        ID={361}
        Name="Mynd ársins"
        Href="/api/hardhead?parentID=42"
        onSubmit={vi.fn()}
      />
    );

    expect(await screen.findByText("ágæt mynd")).toBeInTheDocument();

    const stars = container.querySelectorAll("svg");
    expect(stars).toHaveLength(5);
    fireEvent.click(stars[4]);

    expect(await screen.findByText("frábær mynd")).toBeInTheDocument();

    unmount();

    // Remount with the same QueryClient — should show the saved 5-star rating from cache
    wrap(
      <MovieOfTheYear
        ID={361}
        Name="Mynd ársins"
        Href="/api/hardhead?parentID=42"
        onSubmit={vi.fn()}
      />,
      client
    );

    expect(await screen.findByText("frábær mynd")).toBeInTheDocument();
  });
});

describe("NightOfTheYear & TwentyYearOldMovie error and retry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("NightOfTheYear shows error with retry and disables submit on failure", async () => {
    const timeoutError = new AxiosError("timeout exceeded", "ECONNABORTED");
    mockedGet
      .mockRejectedValueOnce(timeoutError)
      .mockRejectedValueOnce(timeoutError)
      .mockRejectedValueOnce(timeoutError)
      .mockResolvedValueOnce({ data: [sampleNight] });

    wrap(
      <NightOfTheYear
        ID={362}
        Name="Kvöld ársins"
        Href="/api/hardhead?parentID=42"
        onSubmit={vi.fn()}
      />
    );

    expect(
      await screen.findByText("Ekki tókst að sækja kvöld")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Ljúka (Kvöld ársins)" })
    ).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Reyna aftur" }));

    expect(await screen.findByText("Harðhaus #300")).toBeInTheDocument();
    expect(screen.getByText("gestur1")).toBeInTheDocument();
    // Single fetch after retry (no per-night guests or ratings calls)
    expect(mockedGet).toHaveBeenCalledTimes(4);
  });

  it("TwentyYearOldMovie shows error with retry and recovers", async () => {
    const timeoutError = new AxiosError("timeout exceeded", "ECONNABORTED");
    mockedGet
      .mockRejectedValueOnce(timeoutError)
      .mockRejectedValueOnce(timeoutError)
      .mockRejectedValueOnce(timeoutError)
      .mockResolvedValueOnce({ data: [sampleNight] });

    wrap(
      <TwentyYearOldMovie
        ID={102}
        Name="Mynd á uppgjörskvöld"
        Href="/api/hardhead?parentID=20"
        onSubmit={vi.fn()}
      />
    );

    expect(
      await screen.findByText("Ekki tókst að sækja myndir")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reyna aftur" }));

    expect(await screen.findByText("Harðhaus #300")).toBeInTheDocument();
  });
});
