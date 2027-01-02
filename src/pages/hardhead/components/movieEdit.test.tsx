import type { Mocked } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "../../../context/auth";
import MovieEdit from "./movieEdit";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: (key: string) =>
    key === "imagePath" ? "http://localhost:7072" : "http://localhost:7072",
},
}));

const mockedAxios = axios as Mocked<typeof axios>;

const sampleMovie = () => ({
  id: 99,
  name: "Die Hard",
  actor: "Bruce Willis",
  movieKillCount: 23,
  hardheadKillCount: 11,
  imdbUrl: "https://www.imdb.com/title/tt0095016/",
  youtubeUrl: "jaJuwKCmJbY",
  reason: "Jólamynd",
  posterPhoto: { href: "/api/Images/5/content" },
});

const renderMovieEdit = () =>
  render(
    <MemoryRouter initialEntries={["/hardhead/42/edit"]}>
      <AuthContext.Provider
        value={
          { authTokens: { token: "tok" }, setAuthTokens: vi.fn() } as never
        }
      >
        <MovieEdit id={42} />
      </AuthContext.Provider>
    </MemoryRouter>
  );

describe("MovieEdit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedAxios.get.mockImplementation(() =>
      Promise.resolve({ data: sampleMovie() })
    );
  });

  it("renders a visible label tied to every movie field", async () => {
    renderMovieEdit();

    const nameInput = await screen.findByLabelText("Nafn myndar");
    expect(nameInput).toHaveAttribute("id", "movie-name");
    expect(nameInput).not.toHaveAttribute("placeholder");
    await waitFor(() => expect(nameInput).toHaveValue("Die Hard"));

    expect(screen.getByLabelText("Harðhaus")).toHaveValue("Bruce Willis");
    expect(screen.getByLabelText("Heildardráp (valfrjálst)")).toHaveValue("23");
    expect(screen.getByLabelText("Harðhausadráp (valfrjálst)")).toHaveValue(
      "11"
    );

    const imdbInput = screen.getByLabelText("Slóð á IMDB (valfrjálst)");
    expect(imdbInput).toHaveValue("https://www.imdb.com/title/tt0095016/");
    expect(imdbInput).toHaveAttribute(
      "placeholder",
      "https://www.imdb.com/title/…"
    );

    const youtubeInput = screen.getByLabelText(
      "Slóð á trailer á Youtube (valfrjálst)"
    );
    expect(youtubeInput).toHaveValue(
      "https://www.youtube.com/watch?v=jaJuwKCmJbY"
    );
    expect(youtubeInput).toHaveAttribute(
      "placeholder",
      "https://www.youtube.com/watch?v=…"
    );

    const reasonInput = screen.getByLabelText(
      "Ástæða fyrir mynd? (valfrjálst)"
    );
    expect(reasonInput).toHaveValue("Jólamynd");
    expect(reasonInput).not.toHaveAttribute("placeholder");

    const posterInput = screen.getByLabelText("Slóð á poster (valfrjálst)");
    expect(posterInput).toHaveValue("/api/Images/5/content");
    expect(posterInput).toHaveAttribute("placeholder", "https://…");
  });

  it("saves edited movie fields queried by label", async () => {
    mockedAxios.put.mockResolvedValue({ data: {} });

    renderMovieEdit();

    await waitFor(() =>
      expect(screen.getByLabelText("Nafn myndar")).toHaveValue("Die Hard")
    );

    fireEvent.change(screen.getByLabelText("Harðhaus"), {
      target: { value: "John McClane" },
    });
    fireEvent.change(screen.getByLabelText("Heildardráp (valfrjálst)"), {
      target: { value: "25a" },
    });
    fireEvent.change(screen.getByLabelText("Harðhausadráp (valfrjálst)"), {
      target: { value: "12" },
    });
    fireEvent.change(
      screen.getByLabelText("Ástæða fyrir mynd? (valfrjálst)"),
      {
        target: { value: "Besta jólamyndin" },
      }
    );

    fireEvent.click(screen.getByRole("button", { name: "Vista mynd" }));

    await waitFor(() => expect(mockedAxios.put).toHaveBeenCalledTimes(1));
    expect(mockedAxios.put).toHaveBeenCalledWith(
      "http://localhost:7072/api/movies/42",
      expect.objectContaining({
        ID: 99,
        Name: "Die Hard",
        Actor: "John McClane",
        MovieKillCount: "25",
        HardheadKillCount: "12",
        Reason: "Besta jólamyndin",
      }),
      expect.objectContaining({
        headers: { "X-Custom-Authorization": "token tok" },
      })
    );
    expect(await screen.findByText("Mynd vistuð!")).toBeInTheDocument();
  });

  it("fetches a poster image when clicking Sækja mynd", async () => {
    mockedAxios.post.mockResolvedValue({ status: 201, data: { id: 77 } });

    renderMovieEdit();

    await waitFor(() =>
      expect(screen.getByLabelText("Nafn myndar")).toHaveValue("Die Hard")
    );

    const fetchButton = screen.getByRole("button", { name: "Sækja mynd" });
    expect(fetchButton).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Slóð á poster (valfrjálst)"), {
      target: { value: "https://example.com/poster.jpg" },
    });
    expect(fetchButton).toBeEnabled();

    fireEvent.click(fetchButton);

    await waitFor(() =>
      expect(mockedAxios.post).toHaveBeenCalledWith(
        "http://localhost:7072/api/Images",
        {
          source: "https://example.com/poster.jpg",
          name: "Die Hard",
        }
      )
    );
  });
});
