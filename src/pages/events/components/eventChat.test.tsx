import type { Mocked } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import axios from "axios";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../../context/auth";
import { ChatMessage } from "../../../types/chat";
import EventChat from "./eventChat";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedAxios = axios as Mocked<typeof axios>;
const ME = 2630;
const messagesUrl = "http://localhost:7072/api/events/7/messages";
const headers = { headers: { "X-Custom-Authorization": "token jwt" } };

const message = (
  id: number,
  userID: number,
  username: string,
  text: string
): ChatMessage => ({
  id,
  userID,
  username,
  text,
  created: `2027-01-10T1${id}:00:00Z`,
});

const theirs = message(1, 1, "Anna", "Hver kemur með snakkið?");
const mine = message(2, ME, "Kromby", "Ég");

const httpError = (status: number) =>
  Object.assign(new Error(`Status ${status}`), { response: { status } });

const renderChat = (token: string | null = "jwt") => {
  const setAuthTokens = vi.fn();
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <AuthContext.Provider
        value={{ authTokens: token ? { token } : undefined, setAuthTokens }}
      >
        <EventChat
          event={{ id: 7, name: "Þorrablót", date: "2027-01-23T18:00:00" }}
        />
      </AuthContext.Provider>
    </QueryClientProvider>
  );
  return setAuthTokens;
};

const textbox = () =>
  screen.getByRole("textbox", { name: "Skilaboð um viðburðinn" });

describe("EventChat", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.setItem("userID", String(ME));
    mockedAxios.get.mockResolvedValue({ data: [theirs, mine] });
  });

  afterEach(() => localStorage.removeItem("userID"));

  it("shows the event's messages, and lets the user change only their own", async () => {
    renderChat();

    const [first, second] = await screen.findAllByTestId("chat-message");
    expect(mockedAxios.get).toHaveBeenCalledWith(messagesUrl, headers);
    expect(within(first).getByText(theirs.text)).toBeInTheDocument();
    expect(within(first).queryByRole("button")).not.toBeInTheDocument();
    expect(
      within(second).getByRole("button", { name: "Breyta" })
    ).toBeInTheDocument();
    expect(
      within(second).getByRole("button", { name: "Eyða" })
    ).toBeInTheDocument();
  });

  it("posts a message and shows it", async () => {
    mockedAxios.get
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValue({ data: [mine] });
    mockedAxios.post.mockResolvedValue({ data: mine });
    renderChat();
    expect(await screen.findByText("Engin skilaboð enn.")).toBeInTheDocument();

    fireEvent.change(textbox(), { target: { value: "Ég" } });
    fireEvent.click(screen.getByRole("button", { name: "Senda" }));

    expect(await screen.findByTestId("chat-message")).toHaveTextContent("Ég");
    expect(mockedAxios.post).toHaveBeenCalledWith(
      messagesUrl,
      { text: "Ég" },
      headers
    );
    expect(textbox()).toHaveValue("");
  });

  it("uploads a photo without adding it to an album", async () => {
    mockedAxios.post.mockImplementation((url: string) =>
      Promise.resolve(
        url.endsWith("/api/images")
          ? { status: 200, data: { id: 77 } }
          : { data: { ...mine, imageID: 77 } }
      )
    );
    renderChat();
    await screen.findAllByTestId("chat-message");

    fireEvent.change(screen.getByLabelText("Bæta við mynd"), {
      target: { files: [new File(["x"], "a.jpg", { type: "image/jpeg" })] },
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Senda" })).toBeEnabled()
    );
    fireEvent.click(screen.getByRole("button", { name: "Senda" }));

    await waitFor(() =>
      expect(mockedAxios.post).toHaveBeenCalledWith(
        messagesUrl,
        { text: "", imageID: 77 },
        headers
      )
    );
    expect(mockedAxios.post).toHaveBeenCalledWith(
      "http://localhost:7072/api/images",
      expect.objectContaining({ name: "Þorrablót" }),
      expect.anything()
    );
    expect(mockedAxios.post).toHaveBeenCalledTimes(2);
  });

  it("edits and deletes the user's own message", async () => {
    mockedAxios.put.mockResolvedValue({ data: { ...mine, text: "Ekki ég" } });
    mockedAxios.delete.mockResolvedValue({});
    // Only the first list arrives, so what is shown next comes from the changes.
    mockedAxios.get
      .mockResolvedValueOnce({ data: [theirs, mine] })
      .mockReturnValue(new Promise(() => undefined));
    renderChat();

    fireEvent.click(await screen.findByRole("button", { name: "Breyta" }));
    fireEvent.change(
      screen.getByRole("textbox", { name: "Breyta skilaboðum" }),
      {
        target: { value: "Ekki ég" },
      }
    );
    fireEvent.click(screen.getByRole("button", { name: "Vista" }));
    await waitFor(() =>
      expect(mockedAxios.put).toHaveBeenCalledWith(
        `${messagesUrl}/2`,
        { text: "Ekki ég", imageID: null },
        headers
      )
    );

    expect(await screen.findByText("Ekki ég")).toBeInTheDocument();
    expect(screen.queryByText("Ég")).not.toBeInTheDocument();

    fireEvent.click(await screen.findByRole("button", { name: "Eyða" }));
    fireEvent.click(screen.getByRole("button", { name: "Eyða" }));
    await waitFor(() =>
      expect(mockedAxios.delete).toHaveBeenCalledWith(
        `${messagesUrl}/2`,
        headers
      )
    );
    await waitFor(() =>
      expect(screen.getAllByTestId("chat-message")).toHaveLength(1)
    );
  });

  it("doesn't let a list from before the message hide it", async () => {
    let answer: (response: unknown) => void = () => undefined;
    mockedAxios.get
      .mockReturnValueOnce(
        new Promise((resolve) => {
          answer = resolve;
        })
      )
      .mockReturnValue(new Promise(() => undefined));
    mockedAxios.post.mockResolvedValue({ data: mine });
    renderChat();

    fireEvent.change(textbox(), { target: { value: "Ég" } });
    fireEvent.click(screen.getByRole("button", { name: "Senda" }));
    expect(await screen.findByText("Ég")).toBeInTheDocument();
    await act(() => Promise.resolve(answer({ data: [] })));

    expect(screen.getByText("Ég")).toBeInTheDocument();
  });

  it("signs out when the token has expired before a photo is uploaded", async () => {
    mockedAxios.post.mockRejectedValue(httpError(401));
    const setAuthTokens = renderChat();
    await screen.findAllByTestId("chat-message");

    fireEvent.change(screen.getByLabelText("Bæta við mynd"), {
      target: { files: [new File(["x"], "a.jpg", { type: "image/jpeg" })] },
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Senda" })).toBeEnabled()
    );
    fireEvent.click(screen.getByRole("button", { name: "Senda" }));

    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });

  it("keeps the text when the message can't be sent", async () => {
    mockedAxios.post.mockRejectedValue(httpError(500));
    renderChat();
    await screen.findAllByTestId("chat-message");

    fireEvent.change(textbox(), { target: { value: "Halló" } });
    fireEvent.click(screen.getByRole("button", { name: "Senda" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Ekki tókst að senda skilaboðin."
    );
    expect(textbox()).toHaveValue("Halló");
  });

  it("signs out when the token has expired", async () => {
    mockedAxios.get.mockRejectedValue(httpError(401));
    const setAuthTokens = renderChat();

    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });

  it("asks for nothing when logged out", () => {
    renderChat(null);

    expect(mockedAxios.get).not.toHaveBeenCalled();
  });
});
