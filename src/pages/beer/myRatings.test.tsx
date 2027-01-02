import type { Mock } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import MyRatingsPage from "./myRatings";
import { AuthContext } from "../../context/auth";
import { BeerSummary, Season } from "./types";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const openSeason: Season = {
  id: "jolabjor-2026",
  name: "Jólabjór 2026",
  startDate: "2026-11-01T00:00:00Z",
  isOpen: true,
};

const closedSeason: Season = {
  id: "jolabjor-2025",
  name: "Jólabjór 2025",
  startDate: "2025-11-01T00:00:00Z",
  endDate: "2026-01-06T00:00:00Z",
  isOpen: false,
};

const summaries: BeerSummary[] = [
  {
    beer: {
      id: "a",
      name: "Egils Jólabjór",
      producer: "Ölgerðin",
      alcoholPercentage: 5.6,
      country: "Ísland",
      registeredBy: 1,
      registeredAt: "2026-11-01T00:00:00Z",
    },
    myRating: 4,
    myRatedAt: "2026-12-01T20:00:00Z",
    average: 3.8,
    ratingCount: 6,
    rank: 2,
  },
  {
    beer: {
      id: "b",
      name: "Tuborg Lille Jul",
      producer: "Carlsberg",
      alcoholPercentage: 5.4,
      country: "Danmörk",
      registeredBy: 1,
      registeredAt: "2026-11-01T00:00:00Z",
    },
    myRating: 5,
    myRatedAt: "2026-12-05T19:00:00Z",
    average: 4.3,
    ratingCount: 8,
    rank: 1,
  },
  {
    beer: {
      id: "c",
      name: "Jóla Kaldi",
      producer: "Bruggsmiðjan",
      alcoholPercentage: 5.8,
      country: "Ísland",
      registeredBy: 1,
      registeredAt: "2026-11-01T00:00:00Z",
    },
    myRating: 4,
    myRatedAt: "2026-12-10T21:30:00Z",
    ratingCount: 2,
  },
  {
    beer: {
      id: "d",
      name: "Víking Jólabjór",
      producer: "Vífilfell",
      alcoholPercentage: 5.0,
      country: "Ísland",
      registeredBy: 1,
      registeredAt: "2026-11-01T00:00:00Z",
    },
    average: 3.5,
    ratingCount: 5,
    rank: 3,
  },
];

const rowBeerNames = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getByRole("link").textContent);

describe("MyRatingsPage", () => {
  let queryClient: QueryClient;
  const setAuthTokens = vi.fn();

  const mockApi = (
    season: object = openSeason,
    beers: BeerSummary[] = summaries
  ) =>
    (axios.get as Mock).mockImplementation((url: string) =>
      Promise.resolve({
        data: url.endsWith("/beers") ? beers : season,
      })
    );

  const renderPage = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/beer/my-ratings"]}>
          <AuthContext.Provider
            value={{ authTokens: { token: "fake-token" }, setAuthTokens }}
          >
            <MyRatingsPage />
          </AuthContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>
    );

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    mockApi();
  });

  it("shows only beers I have rated, sorted by my stars desc then newest date, with my rating next to the group average", async () => {
    renderPage();

    expect(
      await screen.findByRole("table", { name: "Mínar einkunnir" })
    ).toBeInTheDocument();
    // b (5★), then c (4★, Dec 10), then a (4★, Dec 1). Unrated d is omitted.
    expect(rowBeerNames()).toEqual([
      "Tuborg Lille Jul",
      "Jóla Kaldi",
      "Egils Jólabjór",
    ]);
    expect(screen.queryByText("Víking Jólabjór")).not.toBeInTheDocument();

    // Summary: 3 of 4 beers tasted, personal average (5 + 4 + 4) / 3 = 4.33 → 4,3.
    expect(screen.getByTestId("my-summary")).toHaveTextContent(
      "3 af 4 bjórum smakaðir · Meðaltal þitt: 4,3"
    );

    const topRow = screen.getByTestId("rating-row-b");
    expect(
      within(topRow).getByRole("img", { name: "Þín einkunn: 5 af 5" })
    ).toBeInTheDocument();
    expect(within(topRow).getByTestId("average")).toHaveTextContent(/^4,3$/u);
    expect(
      within(topRow).getByTestId("rated-at").querySelector("time")
    ).toHaveAttribute("dateTime", "2026-12-05T19:00:00Z");

    // c has fewer than 3 ratings, so the group average is shown as a dash.
    const unrankedRow = screen.getByTestId("rating-row-c");
    expect(within(unrankedRow).getByTestId("average")).toHaveTextContent(
      /^–$/u
    );
  });

  it("sorts by date (newest first) when chosen, placing ratings without a date last", async () => {
    mockApi(openSeason, [
      ...summaries,
      {
        beer: {
          id: "e",
          name: "Álfur Jólabjór",
          producer: "Borg",
          alcoholPercentage: 4.8,
          country: "Ísland",
          registeredBy: 1,
          registeredAt: "2026-11-01T00:00:00Z",
        },
        myRating: 5,
      },
    ]);

    renderPage();

    const sort = await screen.findByLabelText("Raða eftir");
    fireEvent.change(sort, { target: { value: "date" } });

    expect(rowBeerNames()).toEqual([
      "Jóla Kaldi",
      "Tuborg Lille Jul",
      "Egils Jólabjór",
      "Álfur Jólabjór",
    ]);
    expect(
      within(screen.getByTestId("rating-row-e")).getByTestId("rated-at")
    ).toHaveTextContent(/^–$/u);

    // Switching back to stars restores star ordering.
    fireEvent.change(sort, { target: { value: "stars" } });
    expect(rowBeerNames()).toEqual([
      "Tuborg Lille Jul",
      "Álfur Jólabjór",
      "Jóla Kaldi",
      "Egils Jólabjór",
    ]);
  });

  it("links each beer to its page and links back to /beer", async () => {
    renderPage();

    expect(
      await screen.findByRole("link", { name: "Tuborg Lille Jul" })
    ).toHaveAttribute("href", "/beer/b");
    expect(
      screen.getByRole("link", { name: "Egils Jólabjór" })
    ).toHaveAttribute("href", "/beer/a");
    expect(
      screen.getByRole("link", { name: "← Allir bjórar" })
    ).toHaveAttribute("href", "/beer");
  });

  it("shows an empty state when I haven't rated any beers this season", async () => {
    mockApi(openSeason, [summaries[3]]);

    renderPage();

    expect(await screen.findByTestId("no-ratings")).toBeInTheDocument();
    expect(screen.queryByLabelText("Raða eftir")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows my ratings on a closed season with the closed notice", async () => {
    mockApi(closedSeason, summaries);

    renderPage();

    expect(await screen.findByTestId("season-closed")).toBeInTheDocument();
    expect(rowBeerNames()).toEqual([
      "Tuborg Lille Jul",
      "Jóla Kaldi",
      "Egils Jólabjór",
    ]);
  });

  it("shows an empty state when there is no season", async () => {
    (axios.get as Mock).mockRejectedValue({ response: { status: 404 } });

    renderPage();

    expect(await screen.findByTestId("no-season")).toBeInTheDocument();
  });

  it("shows an error when fetching fails", async () => {
    (axios.get as Mock).mockRejectedValue({ response: { status: 500 } });

    renderPage();

    expect(await screen.findByTestId("my-ratings-error")).toBeInTheDocument();
    expect(setAuthTokens).not.toHaveBeenCalled();
  });

  it("clears the token and redirects to login on a 401", async () => {
    (axios.get as Mock).mockRejectedValue({ response: { status: 401 } });

    const LoginProbe = () => {
      const location = useLocation();
      return <p data-testid="login-from">{location.state?.from}</p>;
    };

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/beer/my-ratings"]}>
          <AuthContext.Provider
            value={{ authTokens: { token: "expired" }, setAuthTokens }}
          >
            <Routes>
              <Route path="/beer/my-ratings" element={<MyRatingsPage />} />
              <Route path="/login" element={<LoginProbe />} />
            </Routes>
          </AuthContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByTestId("login-from")).toHaveTextContent(
      "/beer/my-ratings"
    );
    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });
});
