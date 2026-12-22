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
import LeaderboardPage from "./leaderboard";
import { AuthContext } from "../../context/auth";
import { BeerSummary, Season } from "./types";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({
  get: () => "http://localhost:7072",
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

// Backend order: ranked first (A #1, B #2, C #3), then unranked (D, E).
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
    rank: 1,
    average: 4.4,
    ratingCount: 8,
    messageCount: 5,
    myRating: 5,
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
    rank: 2,
    average: 3.8,
    ratingCount: 12,
    messageCount: 2,
  },
  {
    beer: {
      id: "c",
      name: "Jóla Kaldi",
      producer: "Bruggsmiðjan",
      alcoholPercentage: 6.2,
      country: "Belgía",
      registeredBy: 1,
      registeredAt: "2026-11-01T00:00:00Z",
    },
    rank: 3,
    average: 3.8,
    ratingCount: 6,
    myRating: 3,
  },
  {
    beer: {
      id: "d",
      name: "Ölvisholt Jólabjór",
      producer: "Ölvisholt",
      alcoholPercentage: 6.5,
      country: "Ísland",
      registeredBy: 1,
      registeredAt: "2026-11-01T00:00:00Z",
    },
    ratingCount: 2,
    messageCount: 1,
    myRating: 4,
  },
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
  },
];

const rowBeerNames = (section: HTMLElement) =>
  within(section)
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getByRole("link").textContent);

describe("LeaderboardPage", () => {
  let queryClient: QueryClient;
  const setAuthTokens = jest.fn();

  const mockApi = (
    season: object = openSeason,
    beers: BeerSummary[] = summaries
  ) =>
    (axios.get as jest.Mock).mockImplementation((url: string) =>
      Promise.resolve({
        data: url.endsWith("/beers") ? beers : season,
      })
    );

  const renderPage = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/beer/leaderboard"]}>
          <AuthContext.Provider
            value={{ authTokens: { token: "fake-token" }, setAuthTokens }}
          >
            <LeaderboardPage />
          </AuthContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>
    );

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    mockApi();
  });

  it("shows ranked beers in backend order with rank, average, count, messages and my rating", async () => {
    renderPage();

    const ranked = await screen.findByTestId("ranked");
    expect(rowBeerNames(ranked)).toEqual([
      "Egils Jólabjór",
      "Tuborg Lille Jul",
      "Jóla Kaldi",
    ]);

    const firstRow = within(ranked).getByTestId("beer-row-a");
    expect(within(firstRow).getByTestId("rank")).toHaveTextContent("1");
    expect(within(firstRow).getByTestId("average")).toHaveTextContent("4,4");
    expect(within(firstRow).getByTestId("rating-count")).toHaveTextContent("8");
    expect(within(firstRow).getByTestId("message-count")).toHaveTextContent(
      "5"
    );
    expect(within(firstRow).getByTestId("my-rating")).toHaveTextContent("5");
    expect(within(firstRow).getByTestId("country")).toHaveTextContent("Ísland");
    expect(within(firstRow).getByTestId("alcohol")).toHaveTextContent("5,6%");

    // b has no myRating, c has no messageCount (omitted by backend)
    const secondRow = within(ranked).getByTestId("beer-row-b");
    expect(within(secondRow).getByTestId("my-rating")).toHaveTextContent("–");
    const thirdRow = within(ranked).getByTestId("beer-row-c");
    expect(within(thirdRow).getByTestId("message-count")).toHaveTextContent(
      "0"
    );
  });

  it("lists unranked beers (rank absent) in a separate section below, sorted by Icelandic name", async () => {
    renderPage();

    const ranked = await screen.findByTestId("ranked");
    const unranked = screen.getByTestId("unranked");
    expect(
      ranked.compareDocumentPosition(unranked) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();

    // "Álfur" sorts before "Ölvisholt" in Icelandic, even though Ölvisholt came first.
    expect(rowBeerNames(unranked)).toEqual([
      "Álfur Jólabjór",
      "Ölvisholt Jólabjór",
    ]);
    const unrankedRow = within(unranked).getByTestId("beer-row-d");
    expect(within(unrankedRow).getByTestId("rank")).toHaveTextContent("–");
    expect(within(unrankedRow).getByTestId("average")).toHaveTextContent("–");
    expect(within(unrankedRow).getByTestId("rating-count")).toHaveTextContent(
      "2"
    );
    expect(within(unrankedRow).getByTestId("message-count")).toHaveTextContent(
      "1"
    );
    expect(within(unrankedRow).getByTestId("my-rating")).toHaveTextContent("4");
  });

  it("shows shared ranks as the same number", async () => {
    mockApi(openSeason, [
      { ...summaries[0], rank: 1, average: 4.0, ratingCount: 3 },
      { ...summaries[1], rank: 1, average: 4.0, ratingCount: 3 },
      { ...summaries[2], rank: 3, average: 3.0, ratingCount: 5 },
    ]);

    renderPage();

    const ranked = await screen.findByTestId("ranked");
    const ranks = within(ranked)
      .getAllByTestId("rank")
      .map((cell) => cell.textContent);
    expect(ranks).toEqual(["1", "1", "3"]);
    expect(screen.queryByTestId("unranked")).not.toBeInTheDocument();
  });

  it("sorts the ranked section by rating count, alcohol % or country while unranked keep name order", async () => {
    renderPage();

    const sort = await screen.findByLabelText("Raða eftir");
    const ranked = screen.getByTestId("ranked");
    const unranked = screen.getByTestId("unranked");

    fireEvent.change(sort, { target: { value: "ratings" } });
    expect(rowBeerNames(ranked)).toEqual([
      "Tuborg Lille Jul",
      "Egils Jólabjór",
      "Jóla Kaldi",
    ]);
    expect(rowBeerNames(unranked)).toEqual([
      "Álfur Jólabjór",
      "Ölvisholt Jólabjór",
    ]);

    fireEvent.change(sort, { target: { value: "alcohol" } });
    expect(rowBeerNames(ranked)).toEqual([
      "Jóla Kaldi",
      "Egils Jólabjór",
      "Tuborg Lille Jul",
    ]);
    expect(rowBeerNames(unranked)).toEqual([
      "Álfur Jólabjór",
      "Ölvisholt Jólabjór",
    ]);

    fireEvent.change(sort, { target: { value: "country" } });
    expect(rowBeerNames(ranked)).toEqual([
      "Jóla Kaldi",
      "Tuborg Lille Jul",
      "Egils Jólabjór",
    ]);
    expect(rowBeerNames(unranked)).toEqual([
      "Álfur Jólabjór",
      "Ölvisholt Jólabjór",
    ]);

    fireEvent.change(sort, { target: { value: "rank" } });
    expect(rowBeerNames(ranked)).toEqual([
      "Egils Jólabjór",
      "Tuborg Lille Jul",
      "Jóla Kaldi",
    ]);
  });

  it("links each row to /beer/:beerID and links back to /beer", async () => {
    renderPage();

    expect(
      await screen.findByRole("link", { name: "Egils Jólabjór" })
    ).toHaveAttribute("href", "/beer/a");
    expect(
      screen.getByRole("link", { name: "Tuborg Lille Jul" })
    ).toHaveAttribute("href", "/beer/b");
    expect(
      screen.getByRole("link", { name: "Ölvisholt Jólabjór" })
    ).toHaveAttribute("href", "/beer/d");
    expect(
      screen.getByRole("link", { name: "← Allir bjórar" })
    ).toHaveAttribute("href", "/beer");
  });

  it("explains when no beers are ranked yet and still shows unranked beers", async () => {
    mockApi(openSeason, summaries.slice(3));

    renderPage();

    expect(await screen.findByTestId("no-ranked")).toBeInTheDocument();
    expect(screen.queryByLabelText("Raða eftir")).not.toBeInTheDocument();
    expect(rowBeerNames(screen.getByTestId("unranked"))).toEqual([
      "Álfur Jólabjór",
      "Ölvisholt Jólabjór",
    ]);
  });

  it("shows the leaderboard as the final result when the season is closed", async () => {
    mockApi(closedSeason, summaries);

    renderPage();

    expect(await screen.findByTestId("season-closed")).toBeInTheDocument();
    expect(rowBeerNames(screen.getByTestId("ranked"))).toEqual([
      "Egils Jólabjór",
      "Tuborg Lille Jul",
      "Jóla Kaldi",
    ]);
  });

  it("shows an empty state when there is no season", async () => {
    (axios.get as jest.Mock).mockRejectedValue({ response: { status: 404 } });

    renderPage();

    expect(await screen.findByTestId("no-season")).toBeInTheDocument();
  });

  it("shows an error when fetching fails", async () => {
    (axios.get as jest.Mock).mockRejectedValue({ response: { status: 500 } });

    renderPage();

    expect(await screen.findByTestId("leaderboard-error")).toBeInTheDocument();
    expect(setAuthTokens).not.toHaveBeenCalled();
  });

  it("clears the token and redirects to login on a 401", async () => {
    (axios.get as jest.Mock).mockRejectedValue({ response: { status: 401 } });

    const LoginProbe = () => {
      const location = useLocation();
      return <p data-testid="login-from">{location.state?.from}</p>;
    };

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/beer/leaderboard"]}>
          <AuthContext.Provider
            value={{ authTokens: { token: "expired" }, setAuthTokens }}
          >
            <Routes>
              <Route path="/beer/leaderboard" element={<LeaderboardPage />} />
              <Route path="/login" element={<LoginProbe />} />
            </Routes>
          </AuthContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByTestId("login-from")).toHaveTextContent(
      "/beer/leaderboard"
    );
    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });
});
