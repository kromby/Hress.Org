import type { Mocked } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../context/auth";
import SingleChat from "./singleChat";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedAxios = axios as Mocked<typeof axios>;
const api = "http://localhost:7072/api/chats/100";
const headers = { headers: { "X-Custom-Authorization": "token jwt" } };

// The API leaves canPost out when it's false.
const closedThread = {
  id: 100,
  name: "STAR TREK",
  categoryID: 40363,
  categoryName: "Dægurmál",
  messageCount: 448,
  lastActivity: "2020-01-08T12:00:00Z",
  href: "/chat/100",
};
const thread = { ...closedThread, canPost: true };

const message = (id: number, userID = 1) => ({
  id,
  userID,
  username: `Notandi ${userID}`,
  text: `Skilaboð ${id}`,
  created: `2020-01-01T00:00:${id}Z`,
});

const httpError = (status: number) =>
  Object.assign(new Error(`Status ${status}`), { response: { status } });

// Answers by address; a function can fail or change its answer.
const respondWith = (answers: Record<string, unknown>) =>
  mockedAxios.get.mockImplementation((url: string) =>
    Promise.resolve().then(() => {
      if (!(url in answers)) throw httpError(404);
      const answer = answers[url];
      return { data: typeof answer === "function" ? answer() : answer };
    })
  );

const newest = { messages: [message(20), message(21)], hasOlder: true };
const older = { messages: [message(10), message(11)] };

const Address = () => <p data-testid="address">{useLocation().pathname}</p>;

const renderPage = (path = "/chat/100") => {
  const setAuthTokens = vi.fn();
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={[path]}>
        <AuthContext.Provider
          value={{ authTokens: { token: "jwt" }, setAuthTokens }}
        >
          <Address />
          <Routes>
            <Route path="/chat/:id" element={<SingleChat />} />
            <Route path="*" element={null} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>
  );
  return setAuthTokens;
};

const texts = () =>
  screen
    .queryAllByTestId("chat-message")
    .map((m) => m.querySelector(".chat-text")?.textContent);
const requestsFor = (url: string) =>
  mockedAxios.get.mock.calls.filter(([called]) => called === url).length;
const olderButton = () =>
  screen.findByRole("button", { name: "Sýna eldri skilaboð" });

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.setItem("userID", "2630");
});

describe("One chat (/chat/:id)", () => {
  it("shows the chat with its name, all its messages counted, and the newest ones", async () => {
    respondWith({ [api]: thread, [`${api}/messages`]: newest });
    renderPage();

    expect(await screen.findByText("Skilaboð 21")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "STAR TREK" })
    ).toBeInTheDocument();
    expect(screen.getByText("448 skilaboð")).toBeInTheDocument();
    expect(mockedAxios.get).toHaveBeenCalledWith(`${api}/messages`, headers);
    expect(screen.getByLabelText("Ný skilaboð")).toBeInTheDocument();
  });

  it("fetches older messages above, until there are none", async () => {
    respondWith({
      [api]: thread,
      [`${api}/messages`]: newest,
      [`${api}/messages?before=20`]: older,
    });
    renderPage();
    fireEvent.click(await olderButton());

    await screen.findByText("Skilaboð 10");
    expect(texts()).toEqual([
      "Skilaboð 10",
      "Skilaboð 11",
      "Skilaboð 20",
      "Skilaboð 21",
    ]);
    expect(
      screen.queryByRole("button", { name: "Sýna eldri skilaboð" })
    ).not.toBeInTheDocument();
  });

  it("fetches older messages once when scrolled to the top", async () => {
    respondWith({
      [api]: thread,
      [`${api}/messages`]: newest,
      [`${api}/messages?before=20`]: older,
    });
    renderPage();
    await olderButton();
    const box = screen.getByRole("region", { name: "Spjallið" });
    fireEvent.scroll(box);
    fireEvent.scroll(box);

    await screen.findByText("Skilaboð 10");
    expect(requestsFor(`${api}/messages?before=20`)).toBe(1);
  });

  it("keeps the messages and offers to try again when older ones can't be fetched", async () => {
    let fails = true;
    respondWith({
      [api]: thread,
      [`${api}/messages`]: newest,
      [`${api}/messages?before=20`]: () => {
        if (fails) throw httpError(500);
        return older;
      },
    });
    renderPage();
    fireEvent.click(await olderButton());

    expect(
      await screen.findByText("Ekki tókst að sækja eldri skilaboð.")
    ).toBeInTheDocument();
    expect(texts()).toEqual(["Skilaboð 20", "Skilaboð 21"]);
    // Scrolling doesn't keep on trying.
    fireEvent.scroll(screen.getByRole("region", { name: "Spjallið" }));
    expect(requestsFor(`${api}/messages?before=20`)).toBe(1);

    fails = false;
    fireEvent.click(await olderButton());
    expect(await screen.findByText("Skilaboð 10")).toBeInTheDocument();
  });

  it("starts at the newest message, and stays put when older ones are added", async () => {
    // jsdom has no layout: each message is 500 pixels high, in a box of 150.
    const height = vi
      .spyOn(HTMLElement.prototype, "scrollHeight", "get")
      .mockImplementation(function (this: HTMLElement) {
        return this.querySelectorAll("[data-testid=chat-message]").length * 500;
      });
    const view = vi
      .spyOn(HTMLElement.prototype, "clientHeight", "get")
      .mockReturnValue(150);
    respondWith({
      [api]: thread,
      [`${api}/messages`]: newest,
      [`${api}/messages?before=20`]: older,
    });
    renderPage();
    await olderButton();
    const box = screen.getByRole("region", { name: "Spjallið" });
    expect(box.scrollTop).toBe(1000);

    fireEvent.scroll(box, { target: { scrollTop: 30 } });
    await screen.findByText("Skilaboð 10");
    expect(box.scrollTop).toBe(1030);

    height.mockRestore();
    view.mockRestore();
  });

  it("stays put when older ones are added with the button, without scrolling first", async () => {
    // A box that's higher than the newest messages.
    const height = vi
      .spyOn(HTMLElement.prototype, "scrollHeight", "get")
      .mockImplementation(function (this: HTMLElement) {
        return this.querySelectorAll("[data-testid=chat-message]").length * 100;
      });
    const view = vi
      .spyOn(HTMLElement.prototype, "clientHeight", "get")
      .mockReturnValue(200);
    respondWith({
      [api]: thread,
      [`${api}/messages`]: newest,
      [`${api}/messages?before=20`]: older,
    });
    renderPage();
    const button = await olderButton();
    const box = screen.getByRole("region", { name: "Spjallið" });
    box.scrollTop = 0;

    fireEvent.click(button);
    await screen.findByText("Skilaboð 10");
    expect(box.scrollTop).toBe(200);

    height.mockRestore();
    view.mockRestore();
  });

  it("fetches the messages again after posting", async () => {
    let posted = false;
    respondWith({
      [api]: thread,
      [`${api}/messages`]: () =>
        posted ? { messages: [message(21), message(22, 2630)] } : newest,
    });
    mockedAxios.post.mockImplementation(() => {
      posted = true;
      return Promise.resolve({ data: message(22, 2630) });
    });
    renderPage();
    fireEvent.change(await screen.findByLabelText("Ný skilaboð"), {
      target: { value: "Skilaboð 22" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Senda" }));

    expect(await screen.findByText("Notandi 2630")).toBeInTheDocument();
    expect(mockedAxios.post).toHaveBeenCalledWith(
      `${api}/messages`,
      { text: "Skilaboð 22", imageID: undefined },
      headers
    );
    // The chat has a new number of messages too.
    await waitFor(() => expect(requestsFor(api)).toBe(2));
  });

  // Anyone can open a photo, so its name mustn't tell about a private chat.
  it("doesn't name a photo after the chat", async () => {
    respondWith({ [api]: thread, [`${api}/messages`]: newest });
    mockedAxios.post.mockResolvedValue({ status: 200, data: { id: 77 } });
    renderPage();

    fireEvent.change(await screen.findByLabelText("Bæta við mynd"), {
      target: { files: [new File(["x"], "a.jpg", { type: "image/jpeg" })] },
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Senda" })).toBeEnabled()
    );
    fireEvent.click(screen.getByRole("button", { name: "Senda" }));

    await waitFor(() =>
      expect(mockedAxios.post).toHaveBeenCalledWith(
        `${api}/messages`,
        { text: "", imageID: 77 },
        headers
      )
    );
    expect(mockedAxios.post).toHaveBeenCalledWith(
      "http://localhost:7072/api/images",
      expect.objectContaining({ name: "Spjall" }),
      expect.anything()
    );
  });

  it("edits and deletes the member's own message", async () => {
    respondWith({
      [api]: thread,
      [`${api}/messages`]: { messages: [message(22, 2630)] },
    });
    mockedAxios.put.mockResolvedValue({ data: message(22, 2630) });
    mockedAxios.delete.mockResolvedValue({});
    renderPage();

    fireEvent.click(await screen.findByRole("button", { name: "Breyta" }));
    fireEvent.click(screen.getByRole("button", { name: "Vista" }));
    await waitFor(() =>
      expect(mockedAxios.put).toHaveBeenCalledWith(
        `${api}/messages/22`,
        { text: "Skilaboð 22", imageID: null },
        headers
      )
    );

    fireEvent.click(await screen.findByRole("button", { name: "Eyða" }));
    fireEvent.click(screen.getByRole("button", { name: "Eyða" }));
    await waitFor(() =>
      expect(mockedAxios.delete).toHaveBeenCalledWith(
        `${api}/messages/22`,
        headers
      )
    );
  });

  it("can only be read when the API doesn't allow writing", async () => {
    respondWith({
      [api]: closedThread,
      [`${api}/messages`]: { messages: [message(22, 2630)] },
    });
    renderPage();

    expect(
      await screen.findByText("Það er ekki hægt að skrifa í þetta spjall hér.")
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Ný skilaboð")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Breyta" })
    ).not.toBeInTheDocument();
  });

  it("goes to the page of its beer or event", async () => {
    respondWith({ [api]: { ...thread, href: "/beer/b1" } });
    renderPage();

    expect(await screen.findByText("/beer/b1")).toBeInTheDocument();
  });

  it.each(["/chat/100", "/chat/x"])("isn't found: %s", async (path) => {
    respondWith({});
    renderPage(path);

    expect(
      await screen.findByText("Spjallið fannst ekki.")
    ).toBeInTheDocument();
  });

  it("says so when the chat can't be fetched", async () => {
    mockedAxios.get.mockRejectedValue(httpError(500));
    renderPage();

    expect(
      await screen.findByText("Ekki tókst að sækja spjallið.")
    ).toBeInTheDocument();
  });

  it("signs out when the token is rejected", async () => {
    mockedAxios.get.mockRejectedValue(httpError(401));
    const setAuthTokens = renderPage();

    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });
});
