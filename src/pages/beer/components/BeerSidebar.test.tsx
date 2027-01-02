import type { Mock } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import BeerSidebar, { formatAverage, tastedText } from "./BeerSidebar";
import { AuthContext } from "../../../context/auth";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const API = "http://localhost:7072/api/beer/seasons";

const season = {
  id: "jolabjor-2026",
  name: "Jólabjór 2026",
  typeID: 232,
  typeName: "Jólabjór",
  startDate: "2026-11-01T00:00:00Z",
  isOpen: true,
};

const beer = (id: string, name: string, extra = {}) => ({
  id,
  name,
  producer: "Ölgerðin",
  country: "Ísland",
  ...extra,
});

// I've rated two of the four beers.
const summaries = [
  { beer: beer("b1", "Egils Jólabjór"), myRating: 4 },
  { beer: beer("b2", "Tuborg Lille Jul"), myRating: 3 },
  { beer: beer("b3", "Jóla Kaldi") },
  { beer: beer("b4", "Víking Jólabjór") },
];

const top = {
  beer: beer("b1", "Egils Jólabjór", { imageID: 279076 }),
  average: 4.3,
  ratingCount: 6,
};

const winners = [
  {
    seasonID: "jolabjor-2025",
    seasonName: "Jólabjór 2025",
    year: 2025,
    winner: { beer: beer("b9", "Jóla Bóndi"), average: 4, ratingCount: 7 },
  },
  {
    seasonID: "jolabjor-2024",
    seasonName: "Jólabjór 2024",
    year: 2024,
    winner: { beer: beer("b8", "Jólagull"), average: 3.85, ratingCount: 5 },
  },
];

const latest = {
  beer: beer("b2", "Tuborg Lille Jul"),
  message: {
    id: 51,
    userID: 7,
    username: "Zigz",
    authorImageID: 3301,
    text: "Mjög jólalegur.\nSmá kanill.",
    created: "2026-12-18T20:15:00Z",
  },
};

interface Responses {
  season?: unknown;
  beers?: unknown;
  top?: unknown;
  winners?: unknown;
  latest?: unknown;
}

// Answers each endpoint the sidebar reads. A 204 has an empty string as data.
const mockApi = ({
  season: s = season,
  beers = summaries,
  top: t = "",
  winners: w = [],
  latest: l = "",
}: Responses = {}) =>
  (axios.get as Mock).mockImplementation((url: string) => {
    if (url.endsWith("/current"))
      return Promise.resolve({ status: 200, data: s });
    if (url.endsWith("/beers"))
      return Promise.resolve({ status: 200, data: beers });
    if (url.endsWith("/top"))
      return Promise.resolve({ status: t ? 200 : 204, data: t });
    if (url.endsWith("/winners"))
      return Promise.resolve({ status: 200, data: w });
    if (url.endsWith("/messages/latest"))
      return Promise.resolve({ status: l ? 200 : 204, data: l });
    return Promise.reject(new Error(`Unexpected ${url}`));
  });

describe("BeerSidebar", () => {
  let queryClient: QueryClient;

  const renderSidebar = (token: string | undefined = "fake-token") =>
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/beer"]}>
          <AuthContext.Provider
            value={{ authTokens: token ? { token } : undefined }}
          >
            <BeerSidebar />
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

  it("has the logo, the season's name and 'Bjórar tímabilsins'", async () => {
    renderSidebar();

    expect(
      await screen.findByRole("heading", { name: "Jólabjór 2026" })
    ).toBeInTheDocument();
    expect(screen.getByText("Bjórar tímabilsins")).toBeInTheDocument();
    expect(screen.getByAltText("Hress.Org")).toHaveAttribute(
      "src",
      "/logo.png"
    );
  });

  it("renders nothing when logged out", () => {
    const { container } = renderSidebar("");

    expect(container).toBeEmptyDOMElement();
    expect(axios.get).not.toHaveBeenCalled();
  });

  it("shows how many of the season's beers I've tasted, with a progress bar", async () => {
    renderSidebar();

    const progress = await screen.findByTestId("season-progress");
    expect(within(progress).getByRole("heading")).toHaveTextContent(
      "Staðan 2026"
    );
    expect(progress).toHaveTextContent("2 af 4 bjórum smakaðir");
    const bar = within(progress).getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "2");
    expect(bar).toHaveAttribute("aria-valuemax", "4");
    expect(
      within(progress).getByRole("link", { name: /mínar einkunnir/iu })
    ).toHaveAttribute("href", "/beer/my-ratings");
  });

  it("hides the progress while the season has no beers", async () => {
    mockApi({ beers: [] });
    renderSidebar();
    await screen.findByRole("heading", { name: "Jólabjór 2026" });
    await waitFor(() =>
      expect(axios.get).toHaveBeenCalledWith(
        `${API}/jolabjor-2026/beers`,
        expect.anything()
      )
    );

    expect(screen.queryByTestId("season-progress")).not.toBeInTheDocument();
  });

  it("hides the top beer while the API has none (204)", async () => {
    renderSidebar();
    await screen.findByTestId("season-progress");
    await waitFor(() =>
      expect(axios.get).toHaveBeenCalledWith(
        `${API}/jolabjor-2026/top`,
        expect.anything()
      )
    );

    expect(screen.queryByTestId("top-beer")).not.toBeInTheDocument();
  });

  it("shows the top beer with its cover, average and votes, linking to its page", async () => {
    mockApi({ top });
    renderSidebar();

    const box = await screen.findByTestId("top-beer");
    expect(
      within(box).getByRole("heading", { name: "Efstur í ár" })
    ).toBeInTheDocument();
    expect(
      within(box).getByRole("link", { name: "Egils Jólabjór" })
    ).toHaveAttribute("href", "/beer/b1");
    expect(within(box).getByTestId("top-beer-score")).toHaveTextContent(
      "4,3 · (6 atkvæði)"
    );
    expect(within(box).getByAltText("Egils Jólabjór")).toHaveAttribute(
      "src",
      "http://localhost:7072/api/images/279076/content?width=112"
    );
    expect(
      within(box).getByRole("link", { name: /stigatöflu/iu })
    ).toHaveAttribute("href", "/beer/leaderboard");
  });

  it("hides the latest comment until someone posts", async () => {
    renderSidebar();
    await screen.findByTestId("season-progress");
    await waitFor(() =>
      expect(axios.get).toHaveBeenCalledWith(
        `${API}/jolabjor-2026/messages/latest`,
        expect.anything()
      )
    );

    expect(screen.queryByTestId("latest-comment")).not.toBeInTheDocument();
  });

  it("shows the latest comment under its beer's name, linked, with author and time", async () => {
    mockApi({ latest });
    renderSidebar();

    const box = await screen.findByTestId("latest-comment");
    const title = within(box).getByRole("heading", {
      name: "Tuborg Lille Jul",
    });
    expect(within(title).getByRole("link")).toHaveAttribute("href", "/beer/b2");
    expect(box).not.toHaveTextContent("Nýjasta ummælið");
    expect(within(box).getByText(/Mjög jólalegur\./)).toHaveClass(
      "beer-side-quote"
    );
    expect(within(box).getByAltText("Zigz")).toHaveAttribute(
      "src",
      "http://localhost:7072/api/images/3301/content?width=80"
    );
    expect(box.querySelector("time")).toHaveAttribute(
      "dateTime",
      "2026-12-18T20:15:00Z"
    );
    expect(box).toHaveClass("beer-side-has-author");
  });

  it("shows a photo-only comment's photo, linking to the beer, with no quote", async () => {
    mockApi({
      latest: {
        ...latest,
        message: {
          ...latest.message,
          authorImageID: undefined,
          text: "",
          imageID: 9001,
        },
      },
    });
    renderSidebar();

    const box = await screen.findByTestId("latest-comment");
    const photo = within(box).getByAltText("Mynd frá Zigz");
    expect(photo).toHaveAttribute(
      "src",
      "http://localhost:7072/api/images/9001/content?width=600"
    );
    expect(photo.closest("a")).toHaveAttribute("href", "/beer/b2");
    expect(box.querySelector(".beer-side-quote")).toBeNull();
    expect(box.querySelector(".author")).toBeNull();
    expect(box).not.toHaveClass("beer-side-has-author");
  });

  it("hides the winners while there are none", async () => {
    renderSidebar();
    await screen.findByTestId("season-progress");
    await waitFor(() =>
      expect(axios.get).toHaveBeenCalledWith(
        `${API}/jolabjor-2026/winners`,
        expect.anything()
      )
    );

    expect(screen.queryByTestId("season-winners")).not.toBeInTheDocument();
  });

  it("lists earlier winners under '{type} ársins', without links", async () => {
    mockApi({ winners });
    renderSidebar();

    const box = await screen.findByTestId("season-winners");
    expect(within(box).getByRole("heading")).toHaveTextContent(
      "Jólabjór ársins"
    );
    const rows = within(box).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("2025");
    expect(rows[0]).toHaveTextContent("Jóla Bóndi");
    expect(rows[0]).toHaveTextContent("4,0");
    expect(rows[1]).toHaveTextContent("2024");
    expect(rows[1]).toHaveTextContent("3,9");
    expect(within(box).queryByRole("link")).not.toBeInTheDocument();
  });

  it("falls back to a plain winners heading when the season has no type name", async () => {
    mockApi({ season: { ...season, typeName: undefined }, winners });
    renderSidebar();

    const box = await screen.findByTestId("season-winners");
    expect(within(box).getByRole("heading")).toHaveTextContent(
      "Sigurvegarar fyrri ára"
    );
  });

  it("shows only the header when there's no season", async () => {
    (axios.get as Mock).mockRejectedValue({ response: { status: 404 } });
    renderSidebar();

    expect(
      await screen.findByRole("heading", { name: "Bjór" })
    ).toBeInTheDocument();
    expect(screen.queryByTestId("season-progress")).not.toBeInTheDocument();
  });
});

describe("tastedText", () => {
  it.each([
    [0, 4, "0 af 4 bjórum smakaðir"],
    [1, 4, "1 af 4 bjórum smakaður"],
    [11, 30, "11 af 30 bjórum smakaðir"],
    [21, 30, "21 af 30 bjórum smakaður"],
    [1, 1, "1 af 1 bjór smakaður"],
    [3, 21, "3 af 21 bjór smakaðir"],
  ])("%i of %i → %s", (tasted, total, expected) => {
    expect(tastedText(tasted, total)).toBe(expected);
  });
});

describe("formatAverage", () => {
  it("uses one decimal with an Icelandic comma", () => {
    expect(formatAverage(4)).toBe("4,0");
    expect(formatAverage(4.25)).toBe("4,3");
  });
});
