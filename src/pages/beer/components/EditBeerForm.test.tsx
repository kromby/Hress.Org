import type { Mock } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import EditBeerForm from "./EditBeerForm";
import { AuthContext } from "../../../context/auth";
import { Beer } from "../types";

const mockUploadPhoto = vi.fn();
const mockAddToAlbum = vi.fn();
vi.mock("../hress", async () => ({
  ...(await vi.importActual("../hress")),
  useHressPhotos: () => ({
    uploadPhoto: (...args: unknown[]) => mockUploadPhoto(...args),
    addToAlbum: (...args: unknown[]) => mockAddToAlbum(...args),
  }),
}));

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const beer: Beer = {
  id: "b1",
  name: "Tuborg Lille Jul",
  producer: "Carlsberg",
  alcoholPercentage: 5.4,
  country: "Danmörk",
  vinbudinUrl: "https://www.vinbudin.is/b1",
  imageID: 279076,
  style: "Lager",
  description: "Danskur jólabjór.",
  registeredBy: 7,
  registeredAt: "2026-11-01T12:00:00Z",
};

const beerUrl = "http://localhost:7072/api/beer/beers/b1";

describe("EditBeerForm", () => {
  let queryClient: QueryClient;
  const onSaved = vi.fn();
  const onCancel = vi.fn();

  const renderForm = (initial: Beer = beer) =>
    render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider
          value={{
            authTokens: { token: "fake-token" },
            setAuthTokens: vi.fn(),
          }}
        >
          <EditBeerForm beer={initial} onSaved={onSaved} onCancel={onCancel} />
        </AuthContext.Provider>
      </QueryClientProvider>
    );

  const save = () =>
    fireEvent.click(screen.getByRole("button", { name: "Vista" }));

  beforeEach(() => {
    vi.clearAllMocks();
    mockUploadPhoto.mockResolvedValue(279080);
    mockAddToAlbum.mockImplementation(() => Promise.resolve());
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  });

  it("fills every field from the beer, with a comma decimal strength", () => {
    renderForm();

    expect(screen.getByLabelText("Nafn")).toHaveValue("Tuborg Lille Jul");
    expect(screen.getByLabelText("Brugghús")).toHaveValue("Carlsberg");
    expect(screen.getByLabelText("Land")).toHaveValue("Danmörk");
    expect(screen.getByLabelText("Styrkleiki %")).toHaveValue("5,4");
    expect(screen.getByLabelText("Vínbúðin (valfrjálst)")).toHaveValue(
      "https://www.vinbudin.is/b1"
    );
    expect(screen.getByLabelText("Tegund (valfrjálst)")).toHaveValue("Lager");
    expect(screen.getByLabelText("Lýsing (valfrjálst)")).toHaveValue(
      "Danskur jólabjór."
    );
  });

  it("leaves the optional fields empty when the beer has none", () => {
    renderForm({
      ...beer,
      vinbudinUrl: undefined,
      style: undefined,
      description: undefined,
      imageID: undefined,
    });

    expect(screen.getByLabelText("Vínbúðin (valfrjálst)")).toHaveValue("");
    expect(screen.getByLabelText("Tegund (valfrjálst)")).toHaveValue("");
    expect(screen.getByLabelText("Lýsing (valfrjálst)")).toHaveValue("");
    expect(
      screen.queryByTestId("edit-beer-current-photo")
    ).not.toBeInTheDocument();
  });

  it("shows the current photo until a new one is picked", () => {
    renderForm();

    const current = screen.getByTestId("edit-beer-current-photo");
    expect(current.querySelector("img")).toHaveAttribute(
      "src",
      "http://localhost:7072/api/images/279076/content?width=192"
    );

    fireEvent.change(screen.getByLabelText("Taka mynd af dósinni"), {
      target: {
        files: [new File(["x"], "can.jpg", { type: "image/jpeg" })],
      },
    });

    expect(
      screen.queryByTestId("edit-beer-current-photo")
    ).not.toBeInTheDocument();
    expect(screen.getByAltText("Mynd af dósinni")).toBeInTheDocument();
  });

  it("shows validation errors, focuses the first one and doesn't save", async () => {
    renderForm();
    fireEvent.change(screen.getByLabelText("Land"), { target: { value: "" } });
    fireEvent.change(screen.getByLabelText("Styrkleiki %"), {
      target: { value: "abc" },
    });

    save();

    expect(await screen.findByText("Land er nauðsynlegt")).toBeInTheDocument();
    expect(
      screen.getByText("Styrkleiki þarf að vera yfir 0 og í mesta lagi 20")
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Land")).toHaveFocus();
    expect(axios.put).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("saves the changes without imageID when no photo was picked", async () => {
    const saved = { ...beer, name: "Tuborg Julebryg", alcoholPercentage: 5.6 };
    (axios.put as Mock).mockResolvedValue({ data: saved });
    renderForm();
    fireEvent.change(screen.getByLabelText("Nafn"), {
      target: { value: "  Tuborg Julebryg " },
    });
    fireEvent.change(screen.getByLabelText("Styrkleiki %"), {
      target: { value: "5,6" },
    });

    save();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved));
    expect(axios.put).toHaveBeenCalledWith(
      beerUrl,
      {
        name: "Tuborg Julebryg",
        producer: "Carlsberg",
        country: "Danmörk",
        alcoholPercentage: 5.6,
        vinbudinUrl: "https://www.vinbudin.is/b1",
        style: "Lager",
        description: "Danskur jólabjór.",
      },
      { headers: { "X-Custom-Authorization": "token fake-token" } }
    );
    const body = (axios.put as Mock).mock.calls[0][1];
    expect(body).not.toHaveProperty("imageID");
    expect(mockUploadPhoto).not.toHaveBeenCalled();
    expect(mockAddToAlbum).not.toHaveBeenCalled();
  });

  it("uploads a new photo, adds it to the album and sends its imageID", async () => {
    (axios.put as Mock).mockResolvedValue({
      data: { ...beer, imageID: 279080 },
    });
    renderForm();
    const file = new File(["x"], "can.jpg", { type: "image/jpeg" });
    fireEvent.change(screen.getByLabelText("Taka mynd af dósinni"), {
      target: { files: [file] },
    });

    save();

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(mockUploadPhoto).toHaveBeenCalledWith(file, "Tuborg Lille Jul");
    expect(mockAddToAlbum).toHaveBeenCalledWith(279080);
    expect(axios.put).toHaveBeenCalledWith(
      beerUrl,
      expect.objectContaining({ imageID: 279080 }),
      expect.anything()
    );
    expect(mockUploadPhoto.mock.invocationCallOrder[0]).toBeLessThan(
      (axios.put as Mock).mock.invocationCallOrder[0]
    );
  });

  it("doesn't upload the photo again when retrying a failed save", async () => {
    (axios.put as Mock)
      .mockRejectedValueOnce({ response: { status: 500 } })
      .mockResolvedValueOnce({ data: { ...beer, imageID: 279080 } });
    renderForm();
    fireEvent.change(screen.getByLabelText("Taka mynd af dósinni"), {
      target: {
        files: [new File(["x"], "can.jpg", { type: "image/jpeg" })],
      },
    });

    save();
    expect(
      await screen.findByText("Ekki tókst að vista bjórinn. Reyndu aftur.")
    ).toBeInTheDocument();
    save();

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(mockUploadPhoto).toHaveBeenCalledTimes(1);
    expect(axios.put).toHaveBeenLastCalledWith(
      beerUrl,
      expect.objectContaining({ imageID: 279080 }),
      expect.anything()
    );
  });

  it("says when another beer has the same name and brewery", async () => {
    (axios.put as Mock).mockRejectedValue({
      response: {
        status: 409,
        data: { duplicate: { id: "b9", name: "Tuborg Lille Jul" } },
      },
    });
    renderForm();

    save();

    expect(
      await screen.findByText(
        "Annar bjór með þessu nafni og brugghúsi er þegar til."
      )
    ).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("says saving failed when the API refuses", async () => {
    (axios.put as Mock).mockRejectedValue({ response: { status: 403 } });
    renderForm();

    save();

    expect(
      await screen.findByText("Ekki tókst að vista bjórinn. Reyndu aftur.")
    ).toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("cancels without saving", () => {
    renderForm();

    fireEvent.click(screen.getByRole("button", { name: "Hætta við" }));

    expect(onCancel).toHaveBeenCalled();
    expect(axios.put).not.toHaveBeenCalled();
  });
});
