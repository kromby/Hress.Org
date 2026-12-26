import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { Link, MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../context/auth";
import SearchChats from "./searchChats";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({
  get: () => "http://localhost:7072",
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;
const api = "http://localhost:7072/api/chats";
const headers = { headers: { "X-Custom-Authorization": "token jwt" } };

const bestBeer = {
  id: 1,
  name: "Besti bjór í heimi",
  categoryID: 28771,
  categoryName: "Annað",
  messageCount: 73,
  lastActivity: "2016-06-25T12:00:00Z",
  href: "/chat/1",
  canPost: true,
};

const renderPage = (path: string) => {
  const setAuthTokens = jest.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <AuthContext.Provider
          value={{ authTokens: { token: "jwt" }, setAuthTokens }}
        >
          <Link to="/chat/search?query=rokk">Önnur leit</Link>
          <SearchChats />
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>
  );
  return setAuthTokens;
};

beforeEach(() => jest.clearAllMocks());

describe("Search results (/chat/search)", () => {
  it("shows the chats with their categories, and no search field", async () => {
    mockedAxios.get.mockResolvedValue({
      data: { items: [bestBeer], total: 23, page: 2, pageSize: 10 },
    });
    renderPage("/chat/search?query=bj%C3%B3r%20%26%20v%C3%ADn&page=2");

    expect(
      await screen.findByRole("link", { name: "Besti bjór í heimi" })
    ).toHaveAttribute("href", "/chat/1");
    expect(mockedAxios.get).toHaveBeenCalledWith(
      `${api}?query=bj%C3%B3r%20%26%20v%C3%ADn&page=2&pageSize=10`,
      headers
    );
    expect(
      screen.getByRole("heading", { name: "Leit: „bjór & vín“" })
    ).toBeInTheDocument();
    expect(screen.getByText("23 spjöll")).toBeInTheDocument();
    expect(screen.getByText("Annað · 73 svör")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Eldri" })).toHaveAttribute(
      "href",
      "/chat/search?query=bj%C3%B3r%20%26%20v%C3%ADn&page=3"
    );
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("says so when nothing is found", async () => {
    mockedAxios.get.mockResolvedValue({
      data: { items: [], page: 1, pageSize: 10 },
    });
    renderPage("/chat/search?query=xyz");

    expect(await screen.findByText("Ekkert fannst.")).toBeInTheDocument();
  });

  it.each(["", "?query=", "?query=%20a%20"])(
    "asks for more letters without searching: %s",
    (search) => {
      renderPage(`/chat/search${search}`);

      expect(
        screen.getByText("Skrifaðu að minnsta kosti tvo stafi.")
      ).toBeInTheDocument();
      expect(mockedAxios.get).not.toHaveBeenCalled();
    }
  );

  it("shows the results of a new search", async () => {
    mockedAxios.get.mockImplementation(async (url: string) => ({
      data: {
        items: [
          url.includes("rokk")
            ? { ...bestBeer, id: 2, name: "Rokk" }
            : bestBeer,
        ],
        total: 1,
        page: 1,
        pageSize: 10,
      },
    }));
    renderPage("/chat/search?query=heimi");
    await screen.findByText("Besti bjór í heimi");

    fireEvent.click(screen.getByText("Önnur leit"));
    expect(
      await screen.findByRole("link", { name: "Rokk" })
    ).toBeInTheDocument();
    expect(screen.queryByText("Besti bjór í heimi")).not.toBeInTheDocument();
  });

  it("tells about an error, and signs out when the token is rejected", async () => {
    mockedAxios.get.mockRejectedValue(
      Object.assign(new Error("401"), { response: { status: 401 } })
    );
    const setAuthTokens = renderPage("/chat/search?query=xyz");

    expect(
      await screen.findByText("Ekki tókst að leita. Reyndu aftur.")
    ).toBeInTheDocument();
    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });
});
