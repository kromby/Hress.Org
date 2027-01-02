import type { Mocked } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../../context/auth";
import ConnectedEvent from "./connectedEvent";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedAxios = axios as Mocked<typeof axios>;

const renderFor = (token?: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <AuthContext.Provider
          value={{
            authTokens: token ? { token } : undefined,
            setAuthTokens: vi.fn(),
          }}
        >
          <ConnectedEvent id={123} />
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>
  );

describe("ConnectedEvent", () => {
  beforeEach(() => vi.clearAllMocks());

  it("links to the event", async () => {
    mockedAxios.get.mockResolvedValue({ data: { id: 7, name: "Þorrablót" } });
    renderFor("jwt");

    expect(
      await screen.findByRole("link", { name: "Þorrablót" })
    ).toHaveAttribute("href", "/events/7");
    expect(mockedAxios.get).toHaveBeenCalledWith(
      "http://localhost:7072/api/events/connected/123",
      { headers: { "X-Custom-Authorization": "token jwt" } }
    );
  });

  it("shows nothing when there is no event", async () => {
    // What axios returns for 204.
    mockedAxios.get.mockResolvedValue({ data: "" });
    const { container } = renderFor("jwt");

    await waitFor(() => expect(mockedAxios.get).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("asks for nothing when logged out", () => {
    const { container } = renderFor();

    expect(mockedAxios.get).not.toHaveBeenCalled();
    expect(container).toBeEmptyDOMElement();
  });
});
