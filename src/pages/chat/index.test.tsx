import type { Mocked } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../context/auth";
import Chats from ".";
import ChatSidebar from "./sidebar";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedAxios = axios as Mocked<typeof axios>;
const api = "http://localhost:7072/api/chats";
const headers = { headers: { "X-Custom-Authorization": "token jwt" } };

const starTrek = {
  id: 100,
  name: "STAR TREK",
  categoryID: 40363,
  categoryName: "Dægurmál",
  messageCount: 448,
  lastActivity: "2020-01-08T12:00:00Z",
  lastUser: { id: 5, username: "Zigz", imageID: 77 },
  href: "/chat/100",
  canPost: true,
};
const beer = {
  ...starTrek,
  id: 200,
  name: "Jóla Gull",
  categoryName: "Ölrýnir",
  messageCount: 1,
  href: "/beer/b1",
};

const renderPage = (path: string, page = <Chats />) => {
  const setAuthTokens = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <AuthContext.Provider
          value={{ authTokens: { token: "jwt" }, setAuthTokens }}
        >
          {page}
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>
  );
  return setAuthTokens;
};

const respondWith = (data: unknown) =>
  mockedAxios.get.mockResolvedValue({ data });
const rejectWith = (status: number) =>
  mockedAxios.get.mockRejectedValue(
    Object.assign(new Error(`Status ${status}`), { response: { status } })
  );

beforeEach(() => vi.clearAllMocks());

describe("Recent chats (/chat)", () => {
  it("shows the 8 most recently used chats, one post each", async () => {
    respondWith({ items: [beer, starTrek], total: 240, page: 1, pageSize: 8 });
    renderPage("/chat");

    expect(
      await screen.findByRole("link", { name: "STAR TREK" })
    ).toHaveAttribute("href", "/chat/100");
    expect(screen.getByRole("link", { name: "Jóla Gull" })).toHaveAttribute(
      "href",
      "/beer/b1"
    );
    expect(mockedAxios.get).toHaveBeenCalledWith(
      `${api}?page=1&pageSize=8`,
      headers
    );
    const post = screen
      .getByText("STAR TREK")
      .closest("article") as HTMLElement;
    expect(within(post).getByText("Dægurmál · 448 svör")).toBeInTheDocument();
    expect(within(post).getByText("Zigz")).toBeInTheDocument();
    expect(within(post).getByAltText("Zigz")).toHaveAttribute(
      "src",
      expect.stringContaining("/api/images/77/content")
    );
    expect(post.querySelector("time")).toHaveTextContent(/^8\. jan\. 2020$/);
    expect(screen.getByText("Ölrýnir · 1 svar")).toBeInTheDocument();
  });

  it("has no button, search field or pager", async () => {
    respondWith({ items: [starTrek], total: 240, page: 1, pageSize: 8 });
    renderPage("/chat");

    await screen.findByText("STAR TREK");
    expect(screen.queryByText("Opna spjall")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.queryByText("Eldri")).not.toBeInTheDocument();
  });

  it("reads a count that the API left out as none", async () => {
    // Undefined values aren't in the JSON either.
    const unanswered = {
      ...starTrek,
      messageCount: undefined,
      lastUser: undefined,
    };
    respondWith({ items: [unanswered], total: 1, page: 1, pageSize: 8 });
    renderPage("/chat");

    expect(await screen.findByText("Dægurmál · 0 svör")).toBeInTheDocument();
  });

  it("says so when the chats can't be fetched", async () => {
    rejectWith(500);
    const setAuthTokens = renderPage("/chat");

    expect(
      await screen.findByText("Ekki tókst að sækja spjallið.")
    ).toBeInTheDocument();
    expect(setAuthTokens).not.toHaveBeenCalled();
  });

  it("signs out when the token is rejected", async () => {
    rejectWith(401);
    const setAuthTokens = renderPage("/chat");

    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });
});

describe("A category (/chat?category=)", () => {
  it("shows a page of its chats without repeating the category", async () => {
    respondWith({ items: [starTrek], total: 23, page: 1, pageSize: 10 });
    renderPage("/chat?category=40363");

    expect(await screen.findByText("448 svör")).toBeInTheDocument();
    expect(mockedAxios.get).toHaveBeenCalledWith(
      `${api}?categoryID=40363&page=1&pageSize=10`,
      headers
    );
    expect(screen.getByRole("link", { name: "Eldri" })).toHaveAttribute(
      "href",
      "/chat?category=40363&page=2"
    );
    expect(
      screen.queryByRole("link", { name: "Nýrri" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("Nýrri")).toHaveClass("disabled");
  });

  it("has no older page after the last one", async () => {
    respondWith({ items: [starTrek], total: 23, page: 3, pageSize: 10 });
    renderPage("/chat?category=40363&page=3");

    expect(await screen.findByRole("link", { name: "Nýrri" })).toHaveAttribute(
      "href",
      "/chat?category=40363&page=2"
    );
    expect(
      screen.queryByRole("link", { name: "Eldri" })
    ).not.toBeInTheDocument();
  });

  it("has no pager when there is only one page", async () => {
    respondWith({ items: [starTrek], total: 10, page: 1, pageSize: 10 });
    renderPage("/chat?category=40363");

    await screen.findByText("STAR TREK");
    expect(screen.queryByText("Eldri")).not.toBeInTheDocument();
  });

  it.each(["0", "x", "-1", ""])(
    "reads page=%s as the first page",
    async (page) => {
      respondWith({ items: [starTrek], total: 1, page: 1, pageSize: 10 });
      renderPage(`/chat?category=40363&page=${page}`);

      await screen.findByText("STAR TREK");
      expect(mockedAxios.get).toHaveBeenCalledWith(
        `${api}?categoryID=40363&page=1&pageSize=10`,
        headers
      );
    }
  );

  it("links back from a page after the last one", async () => {
    respondWith({ items: [], total: 23, page: 9, pageSize: 10 });
    renderPage("/chat?category=40363&page=9");

    expect(await screen.findByRole("link", { name: "Nýrri" })).toHaveAttribute(
      "href",
      "/chat?category=40363&page=3"
    );
  });

  it("says so when it has no chats", async () => {
    respondWith({ items: [], page: 1, pageSize: 10 });
    renderPage("/chat?category=40363");

    expect(await screen.findByText("Engin spjöll enn.")).toBeInTheDocument();
  });

  it("isn't found when it doesn't exist", async () => {
    rejectWith(404);
    renderPage("/chat?category=99");

    expect(
      await screen.findByText("Flokkurinn fannst ekki.")
    ).toBeInTheDocument();
  });

  it("isn't found, or asked for, when it isn't a number", () => {
    renderPage("/chat?category=x");

    expect(screen.getByText("Flokkurinn fannst ekki.")).toBeInTheDocument();
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });
});

describe("Search (/chat?query=)", () => {
  it("shows the found chats like the recent ones, with only a pager added", async () => {
    respondWith({ items: [starTrek], total: 23, page: 2, pageSize: 10 });
    renderPage("/chat?query=bj%C3%B3r+%26+v%C3%ADn&page=2");

    expect(
      await screen.findByRole("link", { name: "STAR TREK" })
    ).toHaveAttribute("href", "/chat/100");
    expect(mockedAxios.get).toHaveBeenCalledWith(
      `${api}?query=bj%C3%B3r%20%26%20v%C3%ADn&page=2&pageSize=10`,
      headers
    );
    expect(screen.getByText("Dægurmál · 448 svör")).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Eldri" })).toHaveAttribute(
      "href",
      "/chat?query=bj%C3%B3r%20%26%20v%C3%ADn&page=3"
    );
  });

  it("says so when nothing is found", async () => {
    respondWith({ items: [], page: 1, pageSize: 10 });
    renderPage("/chat?query=xyz");

    expect(await screen.findByText("Ekkert fannst.")).toBeInTheDocument();
  });

  it("asks for more than one letter without searching", () => {
    renderPage("/chat?query=+a+");

    expect(
      screen.getByText("Skrifaðu að minnsta kosti tvo stafi.")
    ).toBeInTheDocument();
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  it("shows the recent chats when the search is blank", async () => {
    respondWith({ items: [starTrek], total: 240, page: 1, pageSize: 8 });
    renderPage("/chat?query=+");

    await screen.findByText("STAR TREK");
    expect(mockedAxios.get).toHaveBeenCalledWith(
      `${api}?page=1&pageSize=8`,
      headers
    );
  });
});

describe("Sidebar", () => {
  const categories = [
    {
      id: 40363,
      name: "Dægurmál",
      chatCount: 29,
      lastActivity: "2020-01-08T12:00:00Z",
      canCreate: true,
    },
    {
      id: 40367,
      name: "Tónlist",
      chatCount: 1,
      lastActivity: "2017-05-03T12:00:00Z",
      canCreate: true,
    },
    { id: 5, name: "Tómur" },
  ];

  it("lists the categories and marks the chosen one", async () => {
    respondWith(categories);
    renderPage("/chat?category=40367", <ChatSidebar />);

    const chosen = await screen.findByRole("link", { name: "Tónlist" });
    expect(mockedAxios.get).toHaveBeenCalledWith(`${api}/categories`, headers);
    expect(chosen).toHaveAttribute("href", "/chat?category=40367");
    expect(chosen).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Dægurmál" })).not.toHaveAttribute(
      "aria-current"
    );
    expect(screen.getByText("29 spjöll · 8. jan. 2020")).toBeInTheDocument();
    expect(screen.getByText("1 spjall · 3. maí 2017")).toBeInTheDocument();
    expect(screen.getByText("0 spjöll")).toBeInTheDocument();
  });

  it("signs out when the token is rejected", async () => {
    rejectWith(401);
    const setAuthTokens = renderPage("/chat?query=a", <ChatSidebar />);

    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });
});
