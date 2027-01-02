import type { Mocked } from "vitest";
import { ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../../../context/auth";
import VoteNow from "./votenow";
import Election from "./index";

const mockNavigate = vi.fn();

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));
vi.mock("react-router-dom", async () => ({
  ...(await vi.importActual("react-router-dom")),
  useNavigate: () => mockNavigate,
}));

const mockedAxios = axios as Mocked<typeof axios>;
const loggedIn = { token: "abc" };

const show = (ui: ReactNode, authTokens?: { token: string }) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthContext.Provider value={{ authTokens, setAuthTokens: vi.fn() }}>
        <MemoryRouter>{ui}</MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );

beforeEach(() => {
  vi.clearAllMocks();
});

describe("VoteNow", () => {
  it("shows the banner with the start year while the election is open", async () => {
    mockedAxios.get.mockResolvedValue({
      data: { start: "2027-12-26T00:00:00Z", isOpen: true },
    });

    show(<VoteNow />, loggedIn);

    expect(await screen.findByText("Kjósa núna!")).toBeTruthy();
    expect(screen.getByText("2027")).toBeTruthy();
  });

  it("shows nothing when the election is not open", async () => {
    mockedAxios.get.mockResolvedValue({
      data: { start: "2027-12-26T00:00:00Z" },
    });

    show(<VoteNow />, loggedIn);

    await waitFor(() => expect(mockedAxios.get).toHaveBeenCalled());
    expect(screen.queryByText("Kjósa núna!")).toBeNull();
  });

  it("does not ask for the status when logged out", () => {
    show(<VoteNow />);

    expect(mockedAxios.get).not.toHaveBeenCalled();
  });
});

describe("Election", () => {
  it("shows that the election is over instead of going to login", async () => {
    mockedAxios.get.mockRejectedValue({ response: { status: 403 } });

    show(<Election />, loggedIn);

    await waitFor(() => expect(mockedAxios.get).toHaveBeenCalled());
    expect(await screen.findByText("Kosningu lokið")).toBeTruthy();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
