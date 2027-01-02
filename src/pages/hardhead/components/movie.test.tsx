import type { Mock } from "vitest";
import { act, render, screen } from "@testing-library/react";
import axios from "axios";
import Movie from "./movie";
import { Movie as MovieType } from "../../../types/movie";
import { MovieInfo as MovieInfoType } from "../../../types/movieInfo";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));
vi.mock("react-youtube", () => ({
  __esModule: true,
  default: () => null,
}));

const mockedGet = axios.get as Mock;

const sampleMovie: MovieType = {
  id: 42,
  name: "Die Hard",
  actor: "Bruce Willis",
  imdbUrl: "https://www.imdb.com/title/tt0095016/",
  reason: "Jólamyndin sjálf.",
  hardheadKillCount: 11,
  movieKillCount: 23,
  hardhead: { id: 42, href: "/api/hardhead/42" },
  inserted: "2023-12-15T20:00:00Z",
  insertedString: "15. des 2023",
  insertedBy: 1,
};

const sampleMovieInfo: MovieInfoType = {
  id: 42,
  name: "Die Hard",
  description: "An NYPD officer fights terrorists in Nakatomi Plaza.",
  inserted: "2025-08-01T00:00:00Z",
  insertedString: "1. ágú 2025",
  insertedBy: 1,
  year: 1988,
  rated: "R",
  released: "1988-07-20T00:00:00",
  age: 37,
  runtime: 132,
  genre: ["Action", "Thriller"],
  crew: [{ name: "John McTiernan", role: "Director" }],
  language: ["English"],
  country: "United States",
  ratings: {
    "Internet Movie Database": "8.2/10",
    "Rotten Tomatoes": "94%",
    Metacritic: "72/100",
  },
  imdbRating: 8.2,
  imdbVotes: 834704,
};

describe("Movie", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("loads MovieInfo after delay and displays movie metadata and rating icons", async () => {
    mockedGet.mockResolvedValueOnce({ data: sampleMovieInfo });

    render(
      <Movie movie={sampleMovie} id={42} dateShown="2023-12-15T20:00:00" />
    );

    expect(screen.getByText("Die Hard")).toBeInTheDocument();
    expect(screen.getByText("Jólamyndin sjálf.")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(mockedGet).toHaveBeenCalledWith(
      "http://localhost:7072/api/movies/42/info"
    );
    expect(
      await screen.findByText("frá 1988, 35 ára gömul - 132 mín")
    ).toBeInTheDocument();
    expect(screen.getByTestId("rating-icon-imdb")).toBeInTheDocument();
    expect(
      screen.getByTestId("rating-icon-rotten-tomatoes")
    ).toBeInTheDocument();
    expect(screen.getByTestId("rating-icon-metacritic")).toBeInTheDocument();
  });

  it("omits leading dash before runtime when year is missing", async () => {
    mockedGet.mockResolvedValueOnce({
      data: { ...sampleMovieInfo, year: 0, runtime: 95 },
    });

    render(<Movie movie={sampleMovie} id={42} />);

    act(() => {
      vi.advanceTimersByTime(500);
    });

    expect(await screen.findByText("95 mín")).toBeInTheDocument();
  });
});
