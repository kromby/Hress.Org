import { render, screen, waitFor, within } from "@testing-library/react";
import axios from "axios";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ChatThread from "./ChatThread";
import { AuthContext } from "../../../context/auth";
import { ChatMessage } from "../types";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({
  get: () => "http://localhost:7072",
}));

const messagesUrl =
  "http://localhost:7072/api/beer/seasons/jolabjor-2026/beers/b1/messages";

// The API returns messages oldest first. The backend omits null values,
// so a member without a profile photo has no authorImageID.
const messages: ChatMessage[] = [
  {
    id: 1,
    userID: 7,
    username: "kromby",
    authorImageID: 55,
    text: "Fyrsta smökkun.\nSætur en góður.",
    created: "2026-11-04T20:15:00Z",
  },
  {
    id: 2,
    userID: 8,
    username: "gummi",
    text: "<img src=x onerror=alert(1)>",
    created: "2026-11-05T18:30:00Z",
  },
];

describe("ChatThread", () => {
  let queryClient: QueryClient;
  const setAuthTokens = jest.fn();

  const renderComponent = () =>
    render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider
          value={{ authTokens: { token: "fake-token" }, setAuthTokens }}
        >
          <ChatThread
            seasonID="jolabjor-2026"
            beerID="b1"
            beerName="Tuborg Lille Jul"
            isOpen
          />
        </AuthContext.Provider>
      </QueryClientProvider>
    );

  beforeEach(() => {
    jest.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    (axios.get as jest.Mock).mockResolvedValue({ data: messages });
  });

  it("fetches the beer's messages with the Hress token", async () => {
    renderComponent();
    await screen.findAllByTestId("chat-message");

    expect(axios.get).toHaveBeenCalledWith(messagesUrl, {
      headers: { "X-Custom-Authorization": "token fake-token" },
    });
  });

  it("renders messages oldest first with author and time", async () => {
    renderComponent();

    const rows = await screen.findAllByTestId("chat-message");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("kromby")).toBeInTheDocument();
    expect(within(rows[1]).getByText("gummi")).toBeInTheDocument();
    expect(rows[0].querySelector("time")).toHaveAttribute(
      "dateTime",
      "2026-11-04T20:15:00Z"
    );
    expect(rows[0].querySelector("time")).toHaveTextContent("2026");
  });

  it("keeps line breaks in the text", async () => {
    renderComponent();

    const rows = await screen.findAllByTestId("chat-message");
    const text = within(rows[0]).getByText(/Fyrsta smökkun/);
    expect(text.textContent).toBe("Fyrsta smökkun.\nSætur en góður.");
    expect(text).toHaveStyle({ whiteSpace: "pre-wrap" });
  });

  it("renders HTML in a message as literal text", async () => {
    const { container } = renderComponent();

    expect(
      await screen.findByText("<img src=x onerror=alert(1)>")
    ).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("shows a message's photo under its text, linking to a larger one", async () => {
    (axios.get as jest.Mock).mockResolvedValue({
      data: [{ ...messages[0], imageID: 279080 }],
    });
    renderComponent();

    const [row] = await screen.findAllByTestId("chat-message");
    const photo = within(row).getByRole("img", { name: "Mynd frá kromby" });
    expect(photo).toHaveAttribute(
      "src",
      "http://localhost:7072/api/images/279080/content?width=800"
    );
    expect(photo.closest("a")).toHaveAttribute(
      "href",
      "http://localhost:7072/api/images/279080/content?width=1600"
    );
    // The text comes first, then the photo.
    const text = within(row).getByText(/Fyrsta smökkun/);
    expect(
      text.compareDocumentPosition(photo) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it("shows a photo-only message without an empty text line", async () => {
    (axios.get as jest.Mock).mockResolvedValue({
      data: [{ ...messages[0], text: "", imageID: 279080 }],
    });
    renderComponent();

    const [row] = await screen.findAllByTestId("chat-message");
    expect(within(row).getByRole("img")).toBeInTheDocument();
    expect(row.querySelector("p")).toBeNull();
  });

  it("says so when nobody has posted yet", async () => {
    (axios.get as jest.Mock).mockResolvedValue({ data: [] });
    renderComponent();

    expect(await screen.findByTestId("chat-empty")).toHaveTextContent(
      "Engin skilaboð enn."
    );
    expect(screen.getByRole("heading", { name: "Spjall" })).toBeInTheDocument();
    // The body says there are no messages, so the header leaves the count out.
    expect(screen.queryByText(/skilaboð$/)).not.toBeInTheDocument();
  });

  it("clears an expired token when the chat request is unauthorized", async () => {
    (axios.get as jest.Mock).mockRejectedValue({ response: { status: 401 } });
    renderComponent();

    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });

  it("keeps the token on other errors", async () => {
    (axios.get as jest.Mock).mockRejectedValue({ response: { status: 500 } });
    renderComponent();

    await screen.findByTestId("chat-error");
    expect(setAuthTokens).not.toHaveBeenCalled();
  });

  it("shows an error when the chat can't be fetched", async () => {
    (axios.get as jest.Mock).mockRejectedValue(new Error("Network Error"));
    renderComponent();

    expect(await screen.findByTestId("chat-error")).toBeInTheDocument();
  });
});
