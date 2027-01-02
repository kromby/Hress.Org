import type { Mock } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthContext } from "../../context/auth";
import { useAlbums } from "../../hooks/useAlbums";
import AlbumEdit from "./albumEdit";

vi.mock("../../hooks/useAlbums");
vi.mock("../../components", async () => {
  const { createElement } = await vi.importActual<typeof import("react")>("react");
  return {
    Post: ({ title, body }: { title: string; body: React.ReactNode[] }) =>
      createElement("div", null, createElement("h2", null, title), ...body),
  };
});

const mockedUseAlbums = useAlbums as Mock;

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/album/edit"]}>
      <AuthContext.Provider
        value={
          { authTokens: { token: "tok" }, setAuthTokens: vi.fn() } as never
        }
      >
        <Routes>
          <Route path="/album/edit" element={<AlbumEdit />} />
          <Route path="/album/:id/upload" element={<p>Upload page</p>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
  );

describe("AlbumEdit", () => {
  const createAlbum = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockedUseAlbums.mockReturnValue({
      createAlbum,
      loading: false,
      error: null,
    });
  });

  it("renders visible labels tied to Nafn, Dagsetning, and Lýsing", () => {
    renderPage();

    const nameInput = screen.getByLabelText("Nafn");
    expect(nameInput).toHaveAttribute("id", "album-name");
    expect(nameInput).not.toHaveAttribute("placeholder");

    const dateInput = screen.getByLabelText("Dagsetning");
    expect(dateInput).toHaveAttribute("id", "album-date");
    expect((dateInput as HTMLInputElement).value).toMatch(
      /^\d{2}\.\d{2}\.\d{4}$/
    );

    const descriptionInput = screen.getByLabelText("Lýsing");
    expect(descriptionInput).toHaveAttribute("id", "album-description");
    expect(descriptionInput).not.toHaveAttribute("placeholder");
  });

  it("creates an album using fields queried by label and navigates to upload", async () => {
    createAlbum.mockResolvedValue({ id: 123, name: "Sumarferð" });

    renderPage();

    const submitButton = screen.getByRole("button", { name: "Vista albúm" });
    expect(submitButton).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Nafn"), {
      target: { value: "Sumarferð" },
    });
    fireEvent.change(screen.getByLabelText("Lýsing"), {
      target: { value: "Myndir úr ferðinni" },
    });

    expect(submitButton).toBeEnabled();
    fireEvent.click(submitButton);

    await waitFor(() =>
      expect(createAlbum).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "Sumarferð",
          description: "Myndir úr ferðinni",
          date: expect.any(Date),
        })
      )
    );
    expect(await screen.findByText("Upload page")).toBeInTheDocument();
  });
});
