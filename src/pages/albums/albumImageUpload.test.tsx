import type { Mock } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthContext } from "../../context/auth";
import { useAlbums } from "../../hooks/useAlbums";
import { useImages } from "../../hooks/useImages";
import AlbumImageUpload from "./albumImageUpload";

vi.mock("../../hooks/useAlbums");
vi.mock("../../hooks/useImages");
vi.mock("../../components", async () => {
  const { createElement } = await vi.importActual<typeof import("react")>("react");
  return {
    Post: ({ title, body }: { title: string; body: React.ReactNode[] }) =>
      createElement("div", null, createElement("h2", null, title), ...body),
  };
});

const mockedUseAlbums = useAlbums as Mock;
const mockedUseImages = useImages as Mock;

const sampleAlbum = {
  id: 7,
  name: "Árshátíð",
  description: "Myndir",
  date: new Date("2026-10-10"),
  insertedString: "10.10.2026",
  images: { href: "/api/albums/7/images" },
};

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/album/7/upload"]}>
      <AuthContext.Provider
        value={
          { authTokens: { token: "tok" }, setAuthTokens: vi.fn() } as never
        }
      >
        <Routes>
          <Route path="/album/:id/upload" element={<AlbumImageUpload />} />
          <Route path="/album/:id" element={<p>Album page</p>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
  );

describe("AlbumImageUpload", () => {
  const getAlbum = vi.fn();
  const addImage = vi.fn();
  const uploadImage = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    getAlbum.mockResolvedValue(sampleAlbum);
    addImage.mockResolvedValue(sampleAlbum);
    mockedUseAlbums.mockReturnValue({
      getAlbum,
      addImage,
      loading: false,
      error: null,
    });
    mockedUseImages.mockReturnValue({
      uploadImage,
      loading: false,
      error: null,
    });
  });

  it("renders visible labels and a theme-styled file picker button", async () => {
    renderPage();

    const typeSelect = await screen.findByLabelText("Aðferð");
    expect(typeSelect).toHaveAttribute("id", "album-upload-type");
    expect(typeSelect).toHaveValue("file");

    const fileInput = screen.getByLabelText("Myndir af tölvu");
    expect(fileInput).toHaveAttribute("id", "album-image-files");
    expect(fileInput).toHaveAttribute("type", "file");
    expect(fileInput).toHaveClass("album-file-input");

    const pickerButton = screen.getByText("Velja myndir");
    expect(pickerButton.tagName).toBe("LABEL");
    expect(pickerButton).toHaveAttribute("for", "album-image-files");
    expect(pickerButton).toHaveClass("button");
  });

  it("shows selected file count and names and uploads multiple files", async () => {
    uploadImage
      .mockResolvedValueOnce({ id: 101 })
      .mockResolvedValueOnce({ id: 102 });

    renderPage();

    const fileInput = await screen.findByLabelText("Myndir af tölvu");
    const first = new File(["img1"], "fyrsta.jpg", { type: "image/jpeg" });
    const second = new File(["img2"], "onnur.png", { type: "image/png" });

    fireEvent.change(fileInput, { target: { files: [first, second] } });

    expect(screen.getByText("2 myndir valdar")).toBeInTheDocument();
    expect(screen.getByText("fyrsta.jpg")).toBeInTheDocument();
    expect(screen.getByText("onnur.png")).toBeInTheDocument();

    const submitButton = screen.getByRole("button", {
      name: "Hlaða upp mynd(um)",
    });
    expect(submitButton).toBeEnabled();
    fireEvent.click(submitButton);

    await waitFor(() => expect(uploadImage).toHaveBeenCalledTimes(2));
    expect(uploadImage).toHaveBeenNthCalledWith(1, {
      file: first,
      name: "Árshátíð",
      albumId: 7,
    });
    expect(uploadImage).toHaveBeenNthCalledWith(2, {
      file: second,
      name: "Árshátíð",
      albumId: 7,
    });
    expect(addImage).toHaveBeenCalledWith(7, 101);
    expect(addImage).toHaveBeenCalledWith(7, 102);
    expect(
      await screen.findByText("Myndum hefur verið hlaðið upp!")
    ).toBeInTheDocument();
  });

  it("shows singular count for one selected file and rejects non-images", async () => {
    renderPage();

    const fileInput = await screen.findByLabelText("Myndir af tölvu");
    const single = new File(["img"], "ein.jpg", { type: "image/jpeg" });
    fireEvent.change(fileInput, { target: { files: [single] } });

    expect(screen.getByText("1 mynd valin")).toBeInTheDocument();
    expect(screen.getByText("ein.jpg")).toBeInTheDocument();

    const badFile = new File(["text"], "notes.txt", { type: "text/plain" });
    fireEvent.change(fileInput, { target: { files: [badFile] } });

    expect(
      screen.getByText("Aðeins er hægt að hlaða upp myndum")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Hlaða upp mynd(um)" })
    ).toBeDisabled();
  });

  it("uploads an image from a URL queried by label", async () => {
    uploadImage.mockResolvedValue({ id: 205 });

    renderPage();

    const typeSelect = await screen.findByLabelText("Aðferð");
    fireEvent.change(typeSelect, { target: { value: "url" } });

    const urlInput = screen.getByLabelText("Slóð á mynd");
    expect(urlInput).toHaveAttribute("id", "album-image-url");
    expect(urlInput).toHaveAttribute("placeholder", "https://…");

    fireEvent.change(urlInput, {
      target: { value: "https://example.com/photo.jpg" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Hlaða upp mynd(um)" })
    );

    await waitFor(() =>
      expect(uploadImage).toHaveBeenCalledWith({
        source: "https://example.com/photo.jpg",
        name: "Árshátíð",
        albumId: 7,
      })
    );
    expect(addImage).toHaveBeenCalledWith(7, 205);
    expect(
      await screen.findByText("Myndum hefur verið hlaðið upp!")
    ).toBeInTheDocument();
  });
});
