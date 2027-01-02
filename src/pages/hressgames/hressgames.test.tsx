import type { Mocked } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../context/auth";
import { hressGameRoutes } from "./routes";
import HressGameSidebar from "./sidebar";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: { get: () => "" },
}));

const mockedAxios = axios as Mocked<typeof axios>;

const answers: Record<string, unknown> = {
  "/api/hressgames": [
    { id: 5138, number: 2010 },
    { id: 5088, number: 2009 },
  ],
  "/api/hressgames/5138": {
    id: 5138,
    number: 2010,
    location: "Lundarreykjadal",
    weather: "Dásamlegt",
    guestCount: 20,
    description: '<p>Fyrsta keppnin</p><img src="x" onerror="alert(1)">',
    albums: [{ id: 7, name: "Hressó 2010" }],
  },
  "/api/hressgames/5088": { id: 5088, number: 2009 },
  "/api/albums/7/images": [{ id: 70 }, { id: 71 }],
  "/api/hressgames/challenges": [
    { id: 4806, name: "1,2,3 Drekka" },
    { id: 4798, name: "Bjórþol" },
  ],
  "/api/hressgames/challenges/4806": {
    id: 4806,
    name: "1,2,3 Drekka",
    description: "Allir setjast í hring",
    rules: "Einn sopi",
    winners: [
      { id: 1, year: 2005, position: 1, user: { id: 9, username: "zvenni" } },
    ],
  },
  "/api/hressgames/challenges/4798": {
    id: 4798,
    name: "Bjórþol",
    winners: [
      {
        id: 2,
        year: 2004,
        position: 1,
        user: { id: 8, username: "mamma" },
        result: "12,50 sek.",
      },
    ],
  },
};

const notFound = Object.assign(new Error("Not found"), {
  response: { status: 404 },
});

const renderAt = (path: string) =>
  render(
    <AuthContext.Provider value={{ authTokens: { token: "t" } }}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>{hressGameRoutes}</Routes>
          <Routes>
            <Route path="hressgames/*" element={<HressGameSidebar />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </AuthContext.Provider>
  );

beforeEach(() => {
  mockedAxios.get.mockImplementation((url) =>
    url in answers
      ? Promise.resolve({ data: answers[url] })
      : Promise.reject(notFound)
  );
});

it("opens the newest Hressleikur by default", async () => {
  const { container } = renderAt("/hressgames");

  await screen.findByRole("heading", { name: "Hressleikinn 2010" });
  expect(document.title).toBe("Hressleikinn 2010 | Hress.Org");
  expect(screen.getByText("Lundarreykjadal")).toBeInTheDocument();
  expect(screen.getByText("20")).toBeInTheDocument();
  expect(screen.getByText("Dásamlegt")).toBeInTheDocument();
  expect(screen.getByText("Fyrsta keppnin")).toBeInTheDocument();
  expect(container.querySelector("[onerror]")).toBeNull();
  expect(screen.getByRole("link", { name: "Hressó 2010" })).toHaveAttribute(
    "href",
    "/album/7"
  );
  expect(
    await screen.findAllByAltText(/^Mynd \d úr Hressó 2010$/)
  ).toHaveLength(2);
  expect(await screen.findByRole("link", { name: "2010" })).toHaveAttribute(
    "aria-current",
    "page"
  );
});

it("leaves out the empty parts of a year, and a missing banner", async () => {
  const { container } = renderAt("/hressgames/5088");

  await screen.findByRole("heading", { name: "Hressleikinn 2009" });
  expect(screen.queryByText("Staðsetning:")).toBeNull();
  expect(screen.queryByText("Sagan")).toBeNull();
  expect(screen.queryByText("Myndir")).toBeNull();

  const banner = container.querySelector(".hressgame-banner") as Element;
  expect(banner).toHaveAttribute(
    "src",
    "https://hress.azurewebsites.net/Images/H2009.jpg"
  );
  fireEvent.error(banner);
  expect(container.querySelector(".hressgame-banner")).toBeNull();
});

it("shows a challenge, opened from the sidebar", async () => {
  renderAt("/hressgames");

  fireEvent.click(await screen.findByRole("link", { name: "1,2,3 Drekka" }));

  expect(await screen.findByText("Allir setjast í hring")).toBeInTheDocument();
  expect(screen.getByText("Einn sopi")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "zvenni" })).toHaveAttribute(
    "href",
    "/gang/9"
  );
  expect(screen.queryByText("Árangur")).toBeNull();
  expect(screen.getByRole("link", { name: "1,2,3 Drekka" })).toHaveAttribute(
    "aria-current",
    "page"
  );
});

it("shows results when there are any", async () => {
  renderAt("/hressgames/challenges/4798");

  expect(await screen.findByText("12,50 sek.")).toBeInTheDocument();
  expect(screen.queryByText("Reglur")).toBeNull();
});

it.each([
  ["/hressgames/1", "Þessi Hressleikur fannst ekki."],
  ["/hressgames/abc", "Þessi Hressleikur fannst ekki."],
  ["/hressgames/challenges/1", "Þessi þraut fannst ekki."],
  ["/hressgames/challenges/abc", "Þessi þraut fannst ekki."],
])("says that %s wasn't found", async (path, message) => {
  renderAt(path);
  expect(await screen.findByText(message)).toBeInTheDocument();
});

it.each(["/hressgames", "/hressgames/5138", "/hressgames/challenges/4798"])(
  "says when %s couldn't be fetched",
  async (path) => {
    mockedAxios.get.mockRejectedValue(new Error("Network Error"));
    renderAt(path);
    expect(
      await screen.findByText("Ekki tókst að sækja síðuna.")
    ).toBeInTheDocument();
  }
);
