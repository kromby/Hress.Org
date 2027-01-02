import type { Mock } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ChatThread from "./ChatThread";
import { AuthContext } from "../../../context/auth";
import { ChatMessage } from "../../../types/chat";

const mockUploadPhoto = vi.fn();
const mockAddToAlbum = vi.fn();
vi.mock("../hress", async () => ({
  ...(await vi.importActual("../hress")),
  useHressPhotos: () => ({
    uploadPhoto: (...args: unknown[]) => mockUploadPhoto(...args),
    addToAlbum: (...args: unknown[]) => mockAddToAlbum(...args),
  }),
}));

const mockResizeImage = vi.fn();
vi.mock("../../../utils/resizeImage", async () => ({
  ...(await vi.importActual("../../../utils/resizeImage")),
  resizeImage: (...args: unknown[]) => mockResizeImage(...args),
}));

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const messagesUrl =
  "http://localhost:7072/api/beer/seasons/jolabjor-2026/beers/b1/messages";

const posted: ChatMessage = {
  id: 3,
  userID: 7,
  username: "kromby",
  text: "Góður",
  created: "2026-11-06T19:00:00Z",
};

describe("ChatComposer", () => {
  let queryClient: QueryClient;
  const setAuthTokens = vi.fn();

  const renderChat = (isOpen = true) =>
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

  const textbox = () => screen.getByRole("textbox", { name: /Skilaboð/ });
  const sendButton = () => screen.getByRole("button", { name: "Senda" });
  const photoInput = () => screen.getByLabelText("Bæta við mynd");
  const pickPhoto = (file: File) =>
    fireEvent.change(photoInput(), { target: { files: [file] } });

  const original = new File(["original"], "can.jpg", { type: "image/jpeg" });
  const resized = new File(["resized"], "can.jpg", { type: "image/jpeg" });

  beforeEach(() => {
    vi.clearAllMocks();
    mockResizeImage.mockResolvedValue(resized);
    mockUploadPhoto.mockResolvedValue(279080);
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    // Empty before the post, the new message on the refetch after it.
    (axios.get as Mock)
      .mockResolvedValueOnce({ data: [] })
      .mockResolvedValue({ data: [posted] });
    (axios.post as Mock).mockResolvedValue({ data: posted });
  });

  it("posts the text with the Hress token, clears the box and shows the message", async () => {
    renderChat();
    await screen.findByTestId("chat-empty");

    fireEvent.change(textbox(), { target: { value: "Góður" } });
    fireEvent.click(sendButton());

    await waitFor(() => expect(textbox()).toHaveValue(""));
    expect(axios.post).toHaveBeenCalledWith(
      messagesUrl,
      { text: "Góður" },
      { headers: { "X-Custom-Authorization": "token fake-token" } }
    );
    expect(await screen.findByText("Góður")).toBeInTheDocument();
  });

  it("sends line breaks as they were typed", async () => {
    renderChat();
    await screen.findByTestId("chat-empty");

    fireEvent.change(textbox(), { target: { value: "Fyrsta\nÖnnur" } });
    fireEvent.click(sendButton());

    await waitFor(() =>
      expect(axios.post).toHaveBeenCalledWith(
        messagesUrl,
        { text: "Fyrsta\nÖnnur" },
        expect.anything()
      )
    );
  });

  it("send is disabled while the text is blank", async () => {
    renderChat();
    await screen.findByTestId("chat-empty");

    expect(sendButton()).toBeDisabled();
    fireEvent.change(textbox(), { target: { value: "   \n " } });
    expect(sendButton()).toBeDisabled();
    fireEvent.submit(screen.getByTestId("chat-composer"));

    expect(axios.post).not.toHaveBeenCalled();
  });

  it("limits the text to 2000 characters", async () => {
    renderChat();
    await screen.findByTestId("chat-empty");

    expect(textbox()).toHaveAttribute("maxLength", "2000");
  });

  it("keeps the text and shows an error when posting fails", async () => {
    (axios.post as Mock).mockRejectedValue({ response: { status: 500 } });
    renderChat();
    await screen.findByTestId("chat-empty");

    fireEvent.change(textbox(), { target: { value: "Góður" } });
    fireEvent.click(sendButton());

    expect(await screen.findByTestId("chat-post-error")).toBeInTheDocument();
    expect(textbox()).toHaveValue("Góður");
    expect(setAuthTokens).not.toHaveBeenCalled();
  });

  it("clears an expired token when posting is unauthorized", async () => {
    (axios.post as Mock).mockRejectedValue({ response: { status: 401 } });
    renderChat();
    await screen.findByTestId("chat-empty");

    fireEvent.change(textbox(), { target: { value: "Góður" } });
    fireEvent.click(sendButton());

    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });

  it("posts a photo without text: resized, uploaded to the beer album, then sent", async () => {
    renderChat();
    await screen.findByTestId("chat-empty");

    pickPhoto(original);
    await waitFor(() => expect(sendButton()).toBeEnabled());
    fireEvent.click(sendButton());

    await waitFor(() =>
      expect(axios.post).toHaveBeenCalledWith(
        messagesUrl,
        { text: "", imageID: 279080 },
        { headers: { "X-Custom-Authorization": "token fake-token" } }
      )
    );
    expect(mockResizeImage).toHaveBeenCalledWith(original);
    expect(mockUploadPhoto).toHaveBeenCalledWith(resized, "Tuborg Lille Jul");
    expect(mockAddToAlbum).toHaveBeenCalledWith(279080);
    expect(mockUploadPhoto.mock.invocationCallOrder[0]).toBeLessThan(
      (axios.post as Mock).mock.invocationCallOrder[0]
    );
    // The photo is cleared after a successful post.
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Fjarlægja mynd" })
      ).toBeNull()
    );
  });

  it("posts text and a photo together", async () => {
    renderChat();
    await screen.findByTestId("chat-empty");

    fireEvent.change(textbox(), { target: { value: "Sjáið dósina" } });
    pickPhoto(original);
    await waitFor(() => expect(mockResizeImage).toHaveBeenCalled());
    fireEvent.click(sendButton());

    await waitFor(() =>
      expect(axios.post).toHaveBeenCalledWith(
        messagesUrl,
        { text: "Sjáið dósina", imageID: 279080 },
        expect.anything()
      )
    );
    await waitFor(() => expect(textbox()).toHaveValue(""));
  });

  it("doesn't upload the photo again when retrying a failed post", async () => {
    (axios.post as Mock)
      .mockRejectedValueOnce({ response: { status: 500 } })
      .mockResolvedValueOnce({ data: posted });
    renderChat();
    await screen.findByTestId("chat-empty");

    pickPhoto(original);
    await waitFor(() => expect(sendButton()).toBeEnabled());
    fireEvent.click(sendButton());
    expect(await screen.findByTestId("chat-post-error")).toBeInTheDocument();
    fireEvent.click(sendButton());

    await waitFor(() => expect(axios.post).toHaveBeenCalledTimes(2));
    expect(mockUploadPhoto).toHaveBeenCalledTimes(1);
    expect(axios.post).toHaveBeenLastCalledWith(
      messagesUrl,
      { text: "", imageID: 279080 },
      expect.anything()
    );
  });

  it("keeps the text and photo and says so when the upload fails", async () => {
    mockUploadPhoto
      .mockRejectedValueOnce(new Error("upload failed"))
      .mockResolvedValueOnce(279080);
    renderChat();
    await screen.findByTestId("chat-empty");

    fireEvent.change(textbox(), { target: { value: "Góður" } });
    pickPhoto(original);
    await waitFor(() => expect(mockResizeImage).toHaveBeenCalled());
    fireEvent.click(sendButton());

    expect(
      await screen.findByText("Ekki tókst að hlaða upp myndinni. Reyndu aftur.")
    ).toBeInTheDocument();
    expect(axios.post).not.toHaveBeenCalled();
    expect(textbox()).toHaveValue("Góður");

    fireEvent.click(sendButton());
    await waitFor(() =>
      expect(axios.post).toHaveBeenCalledWith(
        messagesUrl,
        { text: "Góður", imageID: 279080 },
        expect.anything()
      )
    );
  });

  it("rejects a file that isn't an image before uploading", async () => {
    renderChat();
    await screen.findByTestId("chat-empty");

    pickPhoto(new File(["x"], "notes.pdf", { type: "application/pdf" }));

    expect(
      await screen.findByText("Aðeins er hægt að hlaða upp myndum")
    ).toBeInTheDocument();
    expect(mockResizeImage).not.toHaveBeenCalled();
    expect(sendButton()).toBeDisabled();
  });

  it("rejects a photo over 10MB before uploading", async () => {
    renderChat();
    await screen.findByTestId("chat-empty");
    const big = new File(["x"], "big.jpg", { type: "image/jpeg" });
    Object.defineProperty(big, "size", { value: 11 * 1024 * 1024 });

    pickPhoto(big);

    expect(
      await screen.findByText("Mynd er of stór. Hámarksstærð er 10MB")
    ).toBeInTheDocument();
    expect(mockResizeImage).not.toHaveBeenCalled();
    expect(sendButton()).toBeDisabled();
  });

  it("lets the phone offer its gallery as well as the camera", async () => {
    renderChat();
    await screen.findByTestId("chat-empty");

    expect(photoInput()).toHaveAttribute("accept", "image/*");
    expect(photoInput()).not.toHaveAttribute("capture");
  });

  it("has no message box when the season is closed", async () => {
    renderChat(false);
    await screen.findByTestId("chat-empty");

    expect(screen.queryByTestId("chat-composer")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByTestId("chat-closed")).toBeInTheDocument();
  });
});
