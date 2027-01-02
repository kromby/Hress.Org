import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import axios from "axios";
import { AuthContext } from "../../context/auth";
import SingleNews from "./singleNews";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({
  get: () => "http://localhost:7072",
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;

const mockNewsGet = (newsData: object, commentsData: object[] = []) => {
  mockedAxios.get.mockImplementation((url: string) =>
    Promise.resolve({
      data: url.endsWith("/comments") ? commentsData : newsData,
    })
  );
};

const renderPage = () =>
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <AuthContext.Provider
        value={{ authTokens: { token: "tok" }, setAuthTokens: jest.fn() }}
      >
        <MemoryRouter initialEntries={["/news/42"]}>
          <Link to="/news/43">Næsta frétt</Link>
          <Routes>
            <Route path="/news/:id" element={<SingleNews />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );

describe("SingleNews", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("does not render script or event handler payloads from news content", async () => {
    mockNewsGet({
      id: 42,
      name: "Hættuleg frétt",
      insertedString: "1. janúar 2024",
      content:
        '<p>Texti</p><script>window.hacked = true</script><img src="x" onerror="window.hacked = true">',
    });

    const { container } = renderPage();

    expect(await screen.findByText("Texti")).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("[onerror]")).toBeNull();
  });

  it("shows an edit link to the author", async () => {
    localStorage.setItem("userID", "2630");
    mockNewsGet({
      id: 42,
      name: "Mín frétt",
      content: "<p>Texti</p>",
      insertedBy: 2630,
    });

    renderPage();

    expect(await screen.findByRole("link", { name: "Breyta" })).toHaveAttribute(
      "href",
      "/news/42/edit"
    );
    localStorage.removeItem("userID");
  });

  it("hides the edit link from other users", async () => {
    localStorage.setItem("userID", "999");
    mockNewsGet({
      id: 42,
      name: "Frétt",
      content: "<p>Texti</p>",
      insertedBy: 2630,
    });

    renderPage();

    expect(await screen.findByText("Texti")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Breyta" })
    ).not.toBeInTheDocument();
    localStorage.removeItem("userID");
  });

  it("renders a side-aligned image next to the text", async () => {
    mockNewsGet({
      id: 42,
      name: "Frétt með mynd",
      content: "<p>Texti</p>",
      image: { id: 55, height: 300, href: "/api/images/55/content" },
      imageAlign: 2,
    });

    const { container } = renderPage();

    expect(await screen.findByText("Texti")).toBeInTheDocument();
    expect(container.querySelector(".image.right img")).toHaveAttribute(
      "src",
      "http://localhost:7072/api/images/55/content?width=500"
    );
    expect(container.querySelector("figure.image.featured")).toBeNull();
  });

  it("renders a top-aligned image as the featured image", async () => {
    mockNewsGet({
      id: 42,
      name: "Frétt með mynd",
      content: "<p>Texti</p>",
      image: { id: 55, height: 300, href: "/api/images/55/content" },
      imageAlign: 4,
    });

    const { container } = renderPage();

    expect(await screen.findByText("Texti")).toBeInTheDocument();
    expect(
      container.querySelector("figure.image.featured img")
    ).toHaveAttribute(
      "src",
      "http://localhost:7072/api/images/55/content?width=1400"
    );
    expect(container.querySelector(".image.right, .image.left")).toBeNull();
  });

  it("does not link the title back to the article", async () => {
    mockNewsGet({ id: 42, name: "Frétt", content: "<p>Texti</p>" });

    renderPage();

    expect(
      await screen.findByRole("heading", { name: "Frétt" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Frétt" })
    ).not.toBeInTheDocument();
  });

  it("loads the new article when the id in the URL changes", async () => {
    mockedAxios.get.mockImplementation((url: string) => {
      if (url.endsWith("/comments")) {
        return Promise.resolve({ data: [] });
      }
      return Promise.resolve({
        data: url.endsWith("/43")
          ? { id: 43, name: "Seinni", content: "<p>Frétt 43</p>" }
          : { id: 42, name: "Fyrri", content: "<p>Frétt 42</p>" },
      });
    });

    renderPage();
    expect(await screen.findByText("Frétt 42")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "Næsta frétt" }));

    expect(await screen.findByText("Frétt 43")).toBeInTheDocument();
  });

  it("renders the comments section below the article", async () => {
    mockNewsGet(
      { id: 42, name: "Frétt", content: "<p>Texti</p>", commentCount: 1 },
      [
        {
          id: 1,
          newsId: 42,
          content: "Flott frétt",
          inserted: "2026-11-22T10:15:00Z",
          insertedBy: 7,
          author: { id: 7, username: "kromby" },
        },
      ]
    );

    renderPage();

    expect(await screen.findByText("Flott frétt")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Athugasemdir" })
    ).toBeInTheDocument();
  });
});
