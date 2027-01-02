import type { Mock } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import BeerHome from "./index";
import { AuthContext } from "../../context/auth";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const beers = [
  {
    beer: {
      id: "b1",
      name: "Tuborg Lille Jul",
      producer: "Carlsberg",
      alcoholPercentage: 5.4,
      country: "Danmörk",
    },
  },
];

describe("BeerHome", () => {
  let queryClient: QueryClient;
  const setAuthTokens = vi.fn();

  const mockSeason = (season: object) =>
    (axios.get as Mock).mockImplementation((url: string) =>
      Promise.resolve({
        data: url.endsWith("/beers") ? beers : season,
      })
    );

  const renderComponent = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AuthContext.Provider
            value={{ authTokens: { token: "fake-token" }, setAuthTokens }}
          >
            <BeerHome />
          </AuthContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>
    );

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  });

  it("shows the current season's name", async () => {
    mockSeason({ id: "jolabjor-2026", name: "Jólabjór 2026", isOpen: true });

    renderComponent();

    expect(await screen.findByText("Jólabjór 2026")).toBeInTheDocument();
    expect(screen.queryByTestId("season-closed")).not.toBeInTheDocument();
  });

  it("lists the season's beers under the season name", async () => {
    mockSeason({ id: "jolabjor-2026", name: "Jólabjór 2026", isOpen: true });

    renderComponent();

    expect(
      await screen.findByRole("link", { name: "Tuborg Lille Jul" })
    ).toHaveAttribute("href", "/beer/b1");
    expect(axios.get).toHaveBeenCalledWith(
      "http://localhost:7072/api/beer/seasons/jolabjor-2026/beers",
      { headers: { "X-Custom-Authorization": "token fake-token" } }
    );
  });

  it("shows an empty state when there is no season", async () => {
    (axios.get as Mock).mockRejectedValue({ response: { status: 404 } });

    renderComponent();

    expect(await screen.findByTestId("no-season")).toBeInTheDocument();
  });

  it("marks a closed season as finished", async () => {
    mockSeason({
      id: "jolabjor-2025",
      name: "Jólabjór 2025",
      isOpen: false,
      endDate: "2026-01-06T00:00:00Z",
    });

    renderComponent();

    expect(await screen.findByTestId("season-closed")).toBeInTheDocument();
  });

  it("treats a season without an isOpen key as closed", async () => {
    // The backend omits default values, so a closed season has no isOpen.
    mockSeason({ id: "jolabjor-2025", name: "Jólabjór 2025" });

    renderComponent();

    expect(await screen.findByTestId("season-closed")).toBeInTheDocument();
  });

  it("sends the Hress token header", async () => {
    mockSeason({ id: "jolabjor-2026", name: "Jólabjór 2026", isOpen: true });

    renderComponent();

    await waitFor(() => {
      expect(axios.get).toHaveBeenCalledWith(
        "http://localhost:7072/api/beer/seasons/current",
        { headers: { "X-Custom-Authorization": "token fake-token" } }
      );
    });
  });

  it("redirects to login with redirect-back state on a 401", async () => {
    (axios.get as Mock).mockRejectedValue({ response: { status: 401 } });

    const LoginProbe = () => {
      const location = useLocation();
      return <p data-testid="login-from">{location.state?.from}</p>;
    };

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/beer"]}>
          <AuthContext.Provider
            value={{ authTokens: { token: "expired" }, setAuthTokens }}
          >
            <Routes>
              <Route path="/beer" element={<BeerHome />} />
              <Route path="/login" element={<LoginProbe />} />
            </Routes>
          </AuthContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByTestId("login-from")).toHaveTextContent("/beer");
    expect(screen.queryByTestId("season-error")).not.toBeInTheDocument();
  });

  it("clears the rejected token on a 401", async () => {
    (axios.get as Mock).mockRejectedValue({ response: { status: 401 } });

    renderComponent();

    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledTimes(1));
    expect(setAuthTokens).toHaveBeenCalledWith();
  });

  it("keeps the token on a 500", async () => {
    (axios.get as Mock).mockRejectedValue({ response: { status: 500 } });

    renderComponent();

    await screen.findByTestId("season-error");
    expect(setAuthTokens).not.toHaveBeenCalled();
  });

  it("shows the generic error on a 500", async () => {
    (axios.get as Mock).mockRejectedValue({ response: { status: 500 } });

    renderComponent();

    expect(await screen.findByTestId("season-error")).toBeInTheDocument();
  });
});
