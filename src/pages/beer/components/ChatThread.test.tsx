import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import axios from "axios";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ChatThread, { continuesPrevious } from "./ChatThread";
import { AuthContext } from "../../../context/auth";
import { ChatMessage } from "../types";

const mockUploadPhoto = jest.fn();
const mockAddToAlbum = jest.fn();
jest.mock("../hress", () => ({
  ...jest.requireActual("../hress"),
  useHressPhotos: () => ({
    uploadPhoto: (...args: unknown[]) => mockUploadPhoto(...args),
    addToAlbum: (...args: unknown[]) => mockAddToAlbum(...args),
  }),
}));

const mockResizeImage = jest.fn();
jest.mock("../resizeImage", () => ({
  ...jest.requireActual("../resizeImage"),
  resizeImage: (...args: unknown[]) => mockResizeImage(...args),
}));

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

  const renderComponent = (isOpen = true) =>
    render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider
          value={{ authTokens: { token: "fake-token" }, setAuthTokens }}
        >
          <ChatThread
            seasonID="jolabjor-2026"
            beerID="b1"
            beerName="Tuborg Lille Jul"
            isOpen={isOpen}
          />
        </AuthContext.Provider>
      </QueryClientProvider>
    );

  const original = new File(["original"], "can.jpg", { type: "image/jpeg" });
  const resized = new File(["resized"], "can.jpg", { type: "image/jpeg" });

  beforeEach(() => {
    jest.clearAllMocks();
    mockResizeImage.mockResolvedValue(resized);
    mockUploadPhoto.mockResolvedValue(279099);
    localStorage.removeItem("userID");
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    (axios.get as jest.Mock).mockResolvedValue({ data: messages });
  });

  afterEach(() => {
    localStorage.removeItem("userID");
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
    expect(text).toHaveClass("beer-chat-text");
  });

  it("renders HTML in a message as literal text", async () => {
    const { container } = renderComponent();

    expect(
      await screen.findByText("<img src=x onerror=alert(1)>")
    ).toBeInTheDocument();
    expect(container.querySelector('img[src="x"]')).toBeNull();
  });

  it("shows a message's photo above its text, linking to a larger one", async () => {
    (axios.get as jest.Mock).mockResolvedValue({
      data: [{ ...messages[0], imageID: 279080 }],
    });
    renderComponent();

    const [row] = await screen.findAllByTestId("chat-message");
    const photo = within(row).getByRole("img", { name: "Mynd frá kromby" });
    expect(photo).toHaveAttribute(
      "src",
      "http://localhost:7072/api/images/279080/content?width=600"
    );
    expect(photo.closest("a")).toHaveAttribute(
      "href",
      "http://localhost:7072/api/images/279080/content?width=1600"
    );
    // The photo and its text share one bubble, the photo first.
    const text = within(row).getByText(/Fyrsta smökkun/);
    expect(
      photo.compareDocumentPosition(text) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(photo.closest(".beer-chat-bubble")).toBe(
      text.closest(".beer-chat-bubble")
    );
  });

  it("shows a photo-only message without an empty text line", async () => {
    (axios.get as jest.Mock).mockResolvedValue({
      data: [{ ...messages[0], text: "", imageID: 279080 }],
    });
    renderComponent();

    const [row] = await screen.findAllByTestId("chat-message");
    expect(within(row).getByRole("img")).toBeInTheDocument();
    expect(row.querySelector("p")).toBeNull();
    // The photo takes the bubble's place.
    expect(row.querySelector(".beer-chat-bubble")).toBeNull();
  });

  it("shows the author's profile photo, or a placeholder without one", async () => {
    renderComponent();

    const rows = await screen.findAllByTestId("chat-message");
    expect(rows[0].querySelector("img.beer-chat-avatar")).toHaveAttribute(
      "src",
      "http://localhost:7072/api/images/55/content?width=80"
    );
    expect(rows[1].querySelector("img")).toBeNull();
    expect(rows[1].querySelector(".beer-chat-avatar-none")).toBeInTheDocument();
  });

  it("marks an edited message", async () => {
    (axios.get as jest.Mock).mockResolvedValue({
      data: [{ ...messages[0], edited: "2026-11-04T20:20:00Z" }],
    });
    renderComponent();

    const [row] = await screen.findAllByTestId("chat-message");
    expect(within(row).getByText("(breytt)")).toBeInTheDocument();
  });

  it("joins a member's messages a few minutes apart under one photo and name", async () => {
    (axios.get as jest.Mock).mockResolvedValue({
      data: [
        messages[0],
        {
          ...messages[0],
          id: 3,
          text: "Passar vel með hamborgarhryggnum.",
          created: "2026-11-04T20:19:00Z",
        },
      ],
    });
    renderComponent();

    const rows = await screen.findAllByTestId("chat-message");
    expect(rows[0].querySelector(".beer-chat-avatar")).toBeInTheDocument();
    expect(rows[1]).toHaveClass("beer-chat-grouped");
    expect(rows[1].querySelector(".beer-chat-avatar")).toBeNull();
    expect(rows[1].querySelector(".beer-chat-meta")).toBeNull();
    // Screen readers still hear who wrote it and when.
    expect(rows[1].querySelector(".beer-chat-hidden")).toHaveTextContent(
      "kromby"
    );
    expect(rows[1].querySelector("time")).toHaveAttribute(
      "dateTime",
      "2026-11-04T20:19:00Z"
    );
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

  it("shows edit and delete only on the signed-in member's own messages while open", async () => {
    localStorage.setItem("userID", "7");
    renderComponent(true);

    const rows = await screen.findAllByTestId("chat-message");
    expect(
      within(rows[0]).getByRole("button", { name: "Breyta" })
    ).toBeInTheDocument();
    expect(
      within(rows[0]).getByRole("button", { name: "Eyða" })
    ).toBeInTheDocument();
    expect(
      within(rows[1]).queryByRole("button", { name: "Breyta" })
    ).toBeNull();
    expect(within(rows[1]).queryByRole("button", { name: "Eyða" })).toBeNull();
  });

  it("hides edit and delete when the season is closed", async () => {
    localStorage.setItem("userID", "7");
    renderComponent(false);

    const rows = await screen.findAllByTestId("chat-message");
    expect(
      within(rows[0]).queryByRole("button", { name: "Breyta" })
    ).toBeNull();
    expect(within(rows[0]).queryByRole("button", { name: "Eyða" })).toBeNull();
  });

  it("edits own message inline and marks it breytt", async () => {
    localStorage.setItem("userID", "7");
    const updated: ChatMessage = {
      ...messages[0],
      text: "Lagaður texti",
      edited: "2026-11-04T20:25:00Z",
    };
    (axios.put as jest.Mock).mockResolvedValue({ data: updated });
    (axios.get as jest.Mock)
      .mockResolvedValueOnce({ data: messages })
      .mockResolvedValueOnce({ data: [updated, messages[1]] });
    renderComponent();

    const rows = await screen.findAllByTestId("chat-message");
    fireEvent.click(within(rows[0]).getByRole("button", { name: "Breyta" }));

    const form = within(rows[0]).getByTestId("chat-edit-form");
    const textarea = within(form).getByRole("textbox", {
      name: "Breyta skilaboðum",
    });
    expect(textarea).toHaveValue(messages[0].text);

    fireEvent.change(textarea, { target: { value: "Lagaður texti" } });
    fireEvent.click(within(form).getByRole("button", { name: "Vista" }));

    await waitFor(() =>
      expect(axios.put).toHaveBeenCalledWith(
        `${messagesUrl}/1`,
        { text: "Lagaður texti", imageID: null },
        { headers: { "X-Custom-Authorization": "token fake-token" } }
      )
    );
    expect(
      await within(rows[0]).findByText(/Lagaður texti/)
    ).toBeInTheDocument();
    expect(within(rows[0]).getByText("(breytt)")).toBeInTheDocument();
    expect(within(rows[0]).queryByTestId("chat-edit-form")).toBeNull();
  });

  it("disables save when editing a text-only message to blank and lets the user cancel", async () => {
    localStorage.setItem("userID", "7");
    renderComponent();

    const rows = await screen.findAllByTestId("chat-message");
    fireEvent.click(within(rows[0]).getByRole("button", { name: "Breyta" }));

    const form = within(rows[0]).getByTestId("chat-edit-form");
    const textarea = within(form).getByRole("textbox", {
      name: "Breyta skilaboðum",
    });
    fireEvent.change(textarea, { target: { value: "   " } });
    expect(within(form).getByRole("button", { name: "Vista" })).toBeDisabled();

    fireEvent.click(within(form).getByRole("button", { name: "Hætta við" }));
    expect(within(rows[0]).queryByTestId("chat-edit-form")).toBeNull();
    expect(axios.put).not.toHaveBeenCalled();
  });

  it("shows an error when editing fails and signs out on 401", async () => {
    localStorage.setItem("userID", "7");
    (axios.put as jest.Mock)
      .mockRejectedValueOnce({ response: { status: 500 } })
      .mockRejectedValueOnce({ response: { status: 401 } });
    renderComponent();

    const rows = await screen.findAllByTestId("chat-message");
    fireEvent.click(within(rows[0]).getByRole("button", { name: "Breyta" }));

    const form = within(rows[0]).getByTestId("chat-edit-form");
    fireEvent.click(within(form).getByRole("button", { name: "Vista" }));
    expect(
      await within(form).findByTestId("chat-edit-error")
    ).toBeInTheDocument();
    expect(setAuthTokens).not.toHaveBeenCalled();

    fireEvent.click(within(form).getByRole("button", { name: "Vista" }));
    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });

  it("asks for confirmation before deleting and removes the message", async () => {
    localStorage.setItem("userID", "7");
    (axios.delete as jest.Mock).mockResolvedValue({ status: 204 });
    (axios.get as jest.Mock)
      .mockResolvedValueOnce({ data: messages })
      .mockResolvedValueOnce({ data: [messages[1]] });
    renderComponent();

    const rows = await screen.findAllByTestId("chat-message");
    fireEvent.click(within(rows[0]).getByRole("button", { name: "Eyða" }));

    const confirm = within(rows[0]).getByTestId("chat-delete-confirm");
    fireEvent.click(within(confirm).getByRole("button", { name: "Hætta við" }));
    expect(axios.delete).not.toHaveBeenCalled();

    fireEvent.click(within(rows[0]).getByRole("button", { name: "Eyða" }));
    const confirmAgain = within(rows[0]).getByTestId("chat-delete-confirm");
    fireEvent.click(within(confirmAgain).getByRole("button", { name: "Eyða" }));

    await waitFor(() =>
      expect(axios.delete).toHaveBeenCalledWith(`${messagesUrl}/1`, {
        headers: { "X-Custom-Authorization": "token fake-token" },
      })
    );
    await waitFor(() =>
      expect(screen.getAllByTestId("chat-message")).toHaveLength(1)
    );
    expect(screen.queryByText(/Fyrsta smökkun/)).not.toBeInTheDocument();
  });

  it("shows an error when deleting fails and signs out on 401", async () => {
    localStorage.setItem("userID", "7");
    (axios.delete as jest.Mock)
      .mockRejectedValueOnce({ response: { status: 500 } })
      .mockRejectedValueOnce({ response: { status: 401 } });
    renderComponent();

    const rows = await screen.findAllByTestId("chat-message");
    fireEvent.click(within(rows[0]).getByRole("button", { name: "Eyða" }));
    const confirm = within(rows[0]).getByTestId("chat-delete-confirm");

    fireEvent.click(within(confirm).getByRole("button", { name: "Eyða" }));
    expect(
      await within(confirm).findByTestId("chat-delete-error")
    ).toBeInTheDocument();
    expect(setAuthTokens).not.toHaveBeenCalled();

    fireEvent.click(within(confirm).getByRole("button", { name: "Eyða" }));
    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });

  it("marks an edited photo-only message", async () => {
    (axios.get as jest.Mock).mockResolvedValue({
      data: [
        {
          ...messages[0],
          text: "",
          imageID: 279080,
          edited: "2026-11-04T20:20:00Z",
        },
      ],
    });
    renderComponent();

    const [row] = await screen.findAllByTestId("chat-message");
    expect(within(row).getByText("(breytt)")).toBeInTheDocument();
  });

  it("removes the photo when editing a message with text and photo", async () => {
    localStorage.setItem("userID", "7");
    const withPhoto: ChatMessage = { ...messages[0], imageID: 279080 };
    const withoutPhoto: ChatMessage = {
      ...messages[0],
      edited: "2026-11-04T20:25:00Z",
    };
    (axios.get as jest.Mock)
      .mockResolvedValueOnce({ data: [withPhoto] })
      .mockResolvedValueOnce({ data: [withoutPhoto] });
    (axios.put as jest.Mock).mockResolvedValue({ data: withoutPhoto });
    renderComponent();

    const [row] = await screen.findAllByTestId("chat-message");
    fireEvent.click(within(row).getByRole("button", { name: "Breyta" }));

    const form = within(row).getByTestId("chat-edit-form");
    expect(
      within(form).getByTestId("chat-edit-current-photo")
    ).toBeInTheDocument();
    fireEvent.click(
      within(form).getByRole("button", { name: "Fjarlægja mynd" })
    );
    expect(within(form).queryByTestId("chat-edit-current-photo")).toBeNull();

    fireEvent.click(within(form).getByRole("button", { name: "Vista" }));

    await waitFor(() =>
      expect(axios.put).toHaveBeenCalledWith(
        `${messagesUrl}/1`,
        { text: withPhoto.text, imageID: null },
        { headers: { "X-Custom-Authorization": "token fake-token" } }
      )
    );
  });

  it("disables save when removing the photo from a photo-only message without adding text", async () => {
    localStorage.setItem("userID", "7");
    (axios.get as jest.Mock).mockResolvedValue({
      data: [{ ...messages[0], text: "", imageID: 279080 }],
    });
    renderComponent();

    const [row] = await screen.findAllByTestId("chat-message");
    fireEvent.click(within(row).getByRole("button", { name: "Breyta" }));

    const form = within(row).getByTestId("chat-edit-form");
    expect(within(form).getByRole("button", { name: "Vista" })).toBeEnabled();

    fireEvent.click(
      within(form).getByRole("button", { name: "Fjarlægja mynd" })
    );
    expect(within(form).getByRole("button", { name: "Vista" })).toBeDisabled();
  });

  it("replaces the photo when editing and uploads the resized image", async () => {
    localStorage.setItem("userID", "7");
    const withPhoto: ChatMessage = { ...messages[0], imageID: 279080 };
    const replaced: ChatMessage = {
      ...messages[0],
      imageID: 279099,
      edited: "2026-11-04T20:25:00Z",
    };
    (axios.get as jest.Mock)
      .mockResolvedValueOnce({ data: [withPhoto] })
      .mockResolvedValueOnce({ data: [replaced] });
    (axios.put as jest.Mock).mockResolvedValue({ data: replaced });
    renderComponent();

    const [row] = await screen.findAllByTestId("chat-message");
    fireEvent.click(within(row).getByRole("button", { name: "Breyta" }));

    const form = within(row).getByTestId("chat-edit-form");
    const fileInput = within(form).getByLabelText("Skipta um mynd");
    fireEvent.change(fileInput, { target: { files: [original] } });

    await waitFor(() => expect(mockResizeImage).toHaveBeenCalledWith(original));
    await waitFor(() =>
      expect(within(form).queryByTestId("chat-edit-current-photo")).toBeNull()
    );

    fireEvent.click(within(form).getByRole("button", { name: "Vista" }));

    await waitFor(() =>
      expect(mockUploadPhoto).toHaveBeenCalledWith(resized, "Tuborg Lille Jul")
    );
    await waitFor(() =>
      expect(axios.put).toHaveBeenCalledWith(
        `${messagesUrl}/1`,
        { text: withPhoto.text, imageID: 279099 },
        { headers: { "X-Custom-Authorization": "token fake-token" } }
      )
    );
  });

  it("keeps the existing photo when editing only the text", async () => {
    localStorage.setItem("userID", "7");
    const withPhoto: ChatMessage = { ...messages[0], imageID: 279080 };
    const updated: ChatMessage = {
      ...withPhoto,
      text: "Nýr myndatexti",
      edited: "2026-11-04T20:25:00Z",
    };
    (axios.get as jest.Mock)
      .mockResolvedValueOnce({ data: [withPhoto] })
      .mockResolvedValueOnce({ data: [updated] });
    (axios.put as jest.Mock).mockResolvedValue({ data: updated });
    renderComponent();

    const [row] = await screen.findAllByTestId("chat-message");
    fireEvent.click(within(row).getByRole("button", { name: "Breyta" }));

    const form = within(row).getByTestId("chat-edit-form");
    fireEvent.change(
      within(form).getByRole("textbox", { name: "Breyta skilaboðum" }),
      { target: { value: "Nýr myndatexti" } }
    );
    fireEvent.click(within(form).getByRole("button", { name: "Vista" }));

    await waitFor(() =>
      expect(axios.put).toHaveBeenCalledWith(
        `${messagesUrl}/1`,
        { text: "Nýr myndatexti", imageID: 279080 },
        { headers: { "X-Custom-Authorization": "token fake-token" } }
      )
    );
    expect(mockUploadPhoto).not.toHaveBeenCalled();
  });

  it("shows an upload error without calling PUT when photo upload fails during edit", async () => {
    localStorage.setItem("userID", "7");
    const errorSpy = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    mockUploadPhoto.mockRejectedValueOnce(new Error("upload failed"));
    renderComponent();

    try {
      const [row] = await screen.findAllByTestId("chat-message");
      fireEvent.click(within(row).getByRole("button", { name: "Breyta" }));

      const form = within(row).getByTestId("chat-edit-form");
      const fileInput = within(form).getByLabelText("Bæta við mynd");
      fireEvent.change(fileInput, { target: { files: [original] } });
      await waitFor(() =>
        expect(mockResizeImage).toHaveBeenCalledWith(original)
      );

      fireEvent.click(within(form).getByRole("button", { name: "Vista" }));

      expect(
        await within(form).findByTestId("chat-edit-upload-error")
      ).toBeInTheDocument();
      expect(axios.put).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });
});

describe("continuesPrevious", () => {
  const first: ChatMessage = {
    id: 1,
    userID: 7,
    username: "kromby",
    text: "a",
    created: "2026-11-04T20:15:00Z",
  };
  const next = (changes: Partial<ChatMessage>): ChatMessage => ({
    ...first,
    id: 2,
    ...changes,
  });

  it.each([
    ["the first message starts a group", undefined, next({}), false],
    [
      "the same member 9 minutes later joins it",
      first,
      next({ created: "2026-11-04T20:24:00Z" }),
      true,
    ],
    [
      "the same member 10 minutes later starts a new one",
      first,
      next({ created: "2026-11-04T20:25:00Z" }),
      false,
    ],
    [
      "another member a minute later starts a new one",
      first,
      next({ userID: 8, created: "2026-11-04T20:16:00Z" }),
      false,
    ],
  ])("%s", (_, previous, message, expected) => {
    expect(continuesPrevious(message, previous)).toBe(expected);
  });
});
