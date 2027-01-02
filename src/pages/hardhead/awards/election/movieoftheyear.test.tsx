import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import axios, { AxiosError } from "axios";
import { AuthContext } from "../../../../context/auth";
import MovieOfTheYear from "./movieoftheyear";

jest.mock("axios", () => {
  const actual = jest.requireActual("axios");
  return {
    ...actual,
    get: jest.fn(),
    post: jest.fn(),
    isAxiosError: actual.isAxiosError,
  };
});

jest.mock("react-global-configuration", () => ({
  get: () => "http://localhost:7072",
}));

const mockedGet = axios.get as jest.Mock;

const sampleNight = {
  id: 5461,
  name: "Harðhaus #300",
  date: "2026-06-01T20:00:00",
  dateString: "1. júní 2026",
  number: 300,
  guestCount: 8,
  host: { id: 1, username: "gestgjafi" },
  year: { id: 42, href: "/api/hardhead/42" },
  ratings: {
    readonly: false,
    ratings: [
      { code: "REP_C_RTNG", name: "Einkunn", myRating: 4 },
      { code: "REP_C_MRTNG", name: "Einkunn myndar", myRating: 5 },
    ],
  },
};

const renderPage = (queryClient?: QueryClient) => {
  const client =
    queryClient ??
    new QueryClient({
      defaultOptions: { queries: { retryDelay: 0 } },
    });

  return render(
    <QueryClientProvider client={client}>
      <AuthContext.Provider
        value={{ authTokens: { token: "abc" }, setAuthTokens: jest.fn() }}
      >
        <MemoryRouter>
          <MovieOfTheYear
            ID={361}
            Name="Mynd ársins"
            Href="/api/hardhead?parentID=42"
            onSubmit={jest.fn()}
          />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
};

describe("MovieOfTheYear", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders nights using preloaded ratings without per-night ratings calls", async () => {
    mockedGet.mockResolvedValueOnce({ data: [sampleNight] });

    renderPage();

    expect(await screen.findByText("Harðhaus #300")).toBeInTheDocument();
    expect(mockedGet).toHaveBeenCalledTimes(1);
    expect(mockedGet).toHaveBeenCalledWith(
      "http://localhost:7072/api/hardhead?parentID=42",
      expect.objectContaining({ timeout: 30000 })
    );
  });

  it("retries transient timeout errors and renders when a retry succeeds", async () => {
    const timeoutError = new AxiosError("timeout exceeded", "ECONNABORTED");
    mockedGet
      .mockRejectedValueOnce(timeoutError)
      .mockResolvedValueOnce({ data: [sampleNight] });

    renderPage();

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

    renderPage();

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
});
