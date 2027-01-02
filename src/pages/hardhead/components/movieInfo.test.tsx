import { render, screen, within } from "@testing-library/react";
import { MovieInfo as MovieInfoType } from "../../../types/movieInfo";
import MovieInfo from "./movieInfo";

const buildMovieInfo = (
  overrides: Partial<MovieInfoType> = {}
): MovieInfoType => ({
  id: 101,
  name: "Die Hard",
  description:
    "An NYPD officer tries to save his wife and several others taken hostage by German terrorists.",
  inserted: "2025-08-01T00:00:00Z",
  insertedString: "1. ágú 2025",
  insertedBy: 1,
  year: 1988,
  rated: "R",
  released: "1988-07-20T00:00:00",
  age: 37,
  runtime: 132,
  genre: ["Action", "Thriller"],
  crew: [
    { name: "Bruce Willis", role: "Actor" },
    { name: "Alan Rickman", role: "Actor" },
    { name: "Steven E. de Souza", role: "Writer" },
    { name: "John McTiernan", role: "Director" },
  ],
  language: ["English", "German"],
  country: "United States",
  awards: "Nominated for 4 Oscars. 8 wins & 6 nominations total",
  ratings: {
    Metacritic: "72/100",
    "Rotten Tomatoes": "94%",
    "Internet Movie Database": "8.2/10",
  },
  metascore: "72",
  imdbRating: 8.2,
  imdbVotes: 834704,
  imdbID: "tt0095016",
  boxOffice: "$83,844,093",
  production: "20th Century Fox",
  ...overrides,
});

describe("MovieInfo", () => {
  it("renders nothing when movieInfo is null or undefined", () => {
    const { container, rerender } = render(<MovieInfo movieInfo={null} />);
    expect(container).toBeEmptyDOMElement();

    rerender(<MovieInfo />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders all detail fields, description, and sorted crew without mutating input", () => {
    const movieInfo = buildMovieInfo();
    const originalCrewOrder = movieInfo.crew.map((member) => member.name);

    render(<MovieInfo movieInfo={movieInfo} />);

    expect(screen.getByText("Nánari upplýsingar")).toBeInTheDocument();
    expect(screen.getByText("Action, Thriller")).toBeInTheDocument();
    expect(screen.getByText("English, German")).toBeInTheDocument();
    expect(screen.getByText("United States")).toBeInTheDocument();
    expect(screen.getByText("$83,844,093")).toBeInTheDocument();
    expect(screen.getByText("R")).toBeInTheDocument();
    expect(screen.getByText("20th Century Fox")).toBeInTheDocument();
    expect(
      screen.getByText("Nominated for 4 Oscars. 8 wins & 6 nominations total")
    ).toBeInTheDocument();
    expect(screen.getByText("Frumsýnd")).toBeInTheDocument();
    expect(screen.getByText(/1988/)).toBeInTheDocument();

    expect(screen.getByText("Lýsing")).toBeInTheDocument();
    expect(
      screen.getByText(/An NYPD officer tries to save his wife/)
    ).toBeInTheDocument();

    const crewItems = screen
      .getByText("Kvikmyndagerðarfólk og leikarar")
      .parentElement?.querySelectorAll(".movie-info-crew-item");
    expect(crewItems).toHaveLength(4);
    expect(crewItems?.[0]).toHaveTextContent("John McTiernan – leikstjóri");
    expect(crewItems?.[1]).toHaveTextContent(
      "Steven E. de Souza – handritshöfundur"
    );
    expect(crewItems?.[2]).toHaveTextContent("Alan Rickman – leikari");
    expect(crewItems?.[3]).toHaveTextContent("Bruce Willis – leikari");

    // Verify original prop array was not mutated
    expect(movieInfo.crew.map((member) => member.name)).toEqual(
      originalCrewOrder
    );
  });

  it("renders bundled SVG icons for IMDb, Rotten Tomatoes, and Metacritic in consistent order", () => {
    const movieInfo = buildMovieInfo();
    const { container } = render(<MovieInfo movieInfo={movieInfo} />);

    expect(screen.getByText("Einkunnir")).toBeInTheDocument();
    expect(container.querySelectorAll("img")).toHaveLength(0);

    const cards = container.querySelectorAll(".movie-info-rating-card");
    expect(cards).toHaveLength(3);

    const imdbCard = within(cards[0] as HTMLElement);
    expect(imdbCard.getByTestId("rating-icon-imdb")).toBeInTheDocument();
    expect(imdbCard.getByText("8.2/10")).toBeInTheDocument();
    expect(
      imdbCard.getByText(`(${(834704).toLocaleString("is-IS")} atkvæði)`)
    ).toBeInTheDocument();

    const rtCard = within(cards[1] as HTMLElement);
    expect(
      rtCard.getByTestId("rating-icon-rotten-tomatoes")
    ).toBeInTheDocument();
    expect(rtCard.getByText("Rotten Tomatoes")).toBeInTheDocument();
    expect(rtCard.getByText("94%")).toBeInTheDocument();

    const mcCard = within(cards[2] as HTMLElement);
    expect(mcCard.getByTestId("rating-icon-metacritic")).toBeInTheDocument();
    expect(mcCard.getByText("Metacritic")).toBeInTheDocument();
    expect(mcCard.getByText("72/100")).toBeInTheDocument();
  });

  it("renders a fallback icon for unknown rating sources", () => {
    const movieInfo = buildMovieInfo({
      ratings: {
        Letterboxd: "4.2/5",
      },
      imdbRating: 0,
      imdbVotes: 0,
      metascore: "N/A",
    });

    render(<MovieInfo movieInfo={movieInfo} />);

    expect(screen.getByTestId("rating-icon-other")).toBeInTheDocument();
    expect(screen.getByText("Letterboxd")).toBeInTheDocument();
    expect(screen.getByText("4.2/5")).toBeInTheDocument();
  });

  it("falls back to imdbRating and metascore when ratings dictionary omits them", () => {
    const movieInfo = buildMovieInfo({
      ratings: {},
      imdbRating: 7.5,
      imdbVotes: 1200,
      metascore: "68",
    });

    render(<MovieInfo movieInfo={movieInfo} />);

    expect(screen.getByTestId("rating-icon-imdb")).toBeInTheDocument();
    expect(screen.getByText("7.5/10")).toBeInTheDocument();
    expect(screen.getByTestId("rating-icon-metacritic")).toBeInTheDocument();
    expect(screen.getByText("68/100")).toBeInTheDocument();
  });

  it("omits empty sections, filters out N/A values, and renders no stray zeroes", () => {
    const movieInfo = buildMovieInfo({
      genre: [],
      language: [],
      country: "N/A",
      released: "0001-01-01T00:00:00",
      boxOffice: "N/A",
      rated: "N/A",
      awards: "N/A",
      production: "N/A",
      ratings: {},
      imdbRating: 0,
      imdbVotes: 0,
      metascore: "N/A",
      description: "A short plot.",
      crew: [],
    });

    const { container } = render(<MovieInfo movieInfo={movieInfo} />);

    expect(screen.queryByText("Nánari upplýsingar")).not.toBeInTheDocument();
    expect(screen.queryByText("Einkunnir")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Kvikmyndagerðarfólk og leikarar")
    ).not.toBeInTheDocument();
    expect(screen.getByText("A short plot.")).toBeInTheDocument();
    expect(container.textContent).not.toContain("0");
    expect(container.textContent).not.toContain("N/A");
  });

  it("returns null when all fields are empty or N/A", () => {
    const movieInfo = buildMovieInfo({
      genre: ["N/A"],
      language: [],
      country: "N/A",
      released: "0001-01-01T00:00:00",
      boxOffice: undefined,
      rated: "",
      awards: "N/A",
      production: undefined,
      ratings: { Metacritic: "N/A" },
      imdbRating: 0,
      imdbVotes: 0,
      metascore: "N/A",
      description: "N/A",
      crew: [{ name: "N/A", role: "Director" }],
    });

    const { container } = render(<MovieInfo movieInfo={movieInfo} />);
    expect(container).toBeEmptyDOMElement();
  });
});
