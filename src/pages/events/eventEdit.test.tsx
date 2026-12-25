import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../context/auth";
import EventEdit from "./eventEdit";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({
  get: () => "http://localhost:7072",
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;

const LoginProbe = () => {
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "";
  return <p data-testid="login-page">Login from: {from}</p>;
};

const renderCreatePage = ({
  token = "jwt-token",
  setAuthTokens = jest.fn(),
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  }),
}: {
  token?: string | null;
  setAuthTokens?: jest.Mock;
  queryClient?: QueryClient;
} = {}) => ({
  setAuthTokens,
  queryClient,
  ...render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/events/new"]}>
        <AuthContext.Provider
          value={{
            authTokens: token ? { token } : undefined,
            setAuthTokens,
          }}
        >
          <Routes>
            <Route path="/" element={<p>Front page</p>} />
            <Route path="/events/new" element={<EventEdit />} />
            <Route path="/login" element={<LoginProbe />} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>
  ),
});

describe("EventEdit (/events/new)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("redirects logged-out users to login with state.from set to /events/new", async () => {
    renderCreatePage({ token: null });

    expect(await screen.findByTestId("login-page")).toHaveTextContent(
      "Login from: /events/new"
    );
  });

  it("validates required name and date and clears errors when edited", async () => {
    renderCreatePage();

    fireEvent.click(screen.getByRole("button", { name: "Vista" }));

    const nameError = await screen.findByText("Nafn vantar.");
    const dateError = screen.getByText("Dagsetning vantar.");
    expect(screen.getByLabelText("Nafn")).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    expect(screen.getByLabelText("Nafn")).toHaveAttribute(
      "aria-describedby",
      nameError.id
    );
    expect(screen.getByLabelText("Dagsetning")).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    expect(screen.getByLabelText("Dagsetning")).toHaveAttribute(
      "aria-describedby",
      dateError.id
    );
    expect(mockedAxios.post).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Nafn"), {
      target: { value: "Fundur" },
    });
    fireEvent.change(screen.getByLabelText("Dagsetning"), {
      target: { value: "20.11.2026" },
    });

    expect(screen.queryByText("Nafn vantar.")).not.toBeInTheDocument();
    expect(screen.queryByText("Dagsetning vantar.")).not.toBeInTheDocument();
  });

  it("defaults daysShownBefore to 6 and public to true, and sends 00:00 when time is omitted", async () => {
    mockedAxios.post.mockResolvedValue({
      data: {
        id: 10,
        name: "Ganga á Esju",
        date: "2026-11-20T00:00:00",
        isPublic: true,
        shownFrom: "2026-11-14T00:00:00",
      },
    });
    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");
    renderCreatePage({ queryClient });

    expect(screen.getByLabelText("Sýna dögum áður")).toHaveValue("6");
    expect(screen.getByLabelText("Aðeins fyrir innskráða")).not.toBeChecked();

    fireEvent.change(screen.getByLabelText("Nafn"), {
      target: { value: "  Ganga á Esju  " },
    });
    fireEvent.change(screen.getByLabelText("Dagsetning"), {
      target: { value: "20.11.2026" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Vista" }));

    await waitFor(() =>
      expect(mockedAxios.post).toHaveBeenCalledWith(
        "http://localhost:7072/api/events",
        {
          name: "Ganga á Esju",
          description: "",
          location: "",
          link: "",
          date: "2026-11-20T00:00:00",
          daysShownBefore: 6,
          isPublic: true,
        },
        { headers: { "X-Custom-Authorization": "token jwt-token" } }
      )
    );
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["events"] });
    expect(await screen.findByText("Front page")).toBeInTheDocument();
  });

  it("saves all fields including wall-clock time and private flag (isPublic: false)", async () => {
    mockedAxios.post.mockResolvedValue({
      data: {
        id: 11,
        name: "Harðhaus #250",
        date: "2026-11-20T20:30:00",
        startTimeString: "20:30",
        shownFrom: "2026-11-06T00:00:00",
      },
    });
    renderCreatePage();

    fireEvent.change(screen.getByLabelText("Nafn"), {
      target: { value: "Harðhaus #250" },
    });
    fireEvent.change(screen.getByLabelText("Lýsing"), {
      target: { value: "Hittumst stundvíslega" },
    });
    fireEvent.change(screen.getByLabelText("Staðsetning"), {
      target: { value: "Bláskógar 3" },
    });
    fireEvent.change(screen.getByLabelText("Hlekkur"), {
      target: { value: "/hardhead/250" },
    });
    fireEvent.change(screen.getByLabelText("Dagsetning"), {
      target: { value: "20.11.2026" },
    });
    fireEvent.change(screen.getByLabelText("Klukkan (valfrjálst)"), {
      target: { value: "20:30" },
    });
    fireEvent.change(screen.getByLabelText("Sýna dögum áður"), {
      target: { value: "14" },
    });
    fireEvent.click(screen.getByLabelText("Aðeins fyrir innskráða"));
    fireEvent.click(screen.getByRole("button", { name: "Vista" }));

    await waitFor(() =>
      expect(mockedAxios.post).toHaveBeenCalledWith(
        "http://localhost:7072/api/events",
        {
          name: "Harðhaus #250",
          description: "Hittumst stundvíslega",
          location: "Bláskógar 3",
          link: "/hardhead/250",
          date: "2026-11-20T20:30:00",
          daysShownBefore: 14,
          isPublic: false,
        },
        { headers: { "X-Custom-Authorization": "token jwt-token" } }
      )
    );
    expect(await screen.findByText("Front page")).toBeInTheDocument();
  });

  it("clears the form and confirms only after 'Vista og skrá annan' succeeds", async () => {
    let resolvePost: ((value: unknown) => void) | undefined;
    mockedAxios.post.mockReturnValue(
      new Promise((resolve) => {
        resolvePost = resolve;
      })
    );
    renderCreatePage();

    fireEvent.change(screen.getByLabelText("Nafn"), {
      target: { value: "Fyrri viðburður" },
    });
    fireEvent.change(screen.getByLabelText("Lýsing"), {
      target: { value: "Lýsing" },
    });
    fireEvent.change(screen.getByLabelText("Dagsetning"), {
      target: { value: "20.11.2026" },
    });
    fireEvent.change(screen.getByLabelText("Klukkan (valfrjálst)"), {
      target: { value: "19:00" },
    });
    fireEvent.change(screen.getByLabelText("Sýna dögum áður"), {
      target: { value: "10" },
    });
    fireEvent.click(screen.getByLabelText("Aðeins fyrir innskráða"));

    fireEvent.click(
      screen.getByRole("button", { name: "Vista og skrá annan" })
    );

    // Before the request resolves, nothing is cleared or confirmed yet.
    expect(screen.queryByText("Viðburður vistaður!")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Nafn")).toHaveValue("Fyrri viðburður");

    resolvePost?.({ data: { id: 12, name: "Fyrri viðburður" } });

    expect(await screen.findByText("Viðburður vistaður!")).toBeInTheDocument();
    expect(screen.getByLabelText("Nafn")).toHaveValue("");
    expect(screen.getByLabelText("Lýsing")).toHaveValue("");
    expect(screen.getByLabelText("Dagsetning")).toHaveValue("");
    expect(screen.getByLabelText("Klukkan (valfrjálst)")).toHaveValue("");
    expect(screen.getByLabelText("Sýna dögum áður")).toHaveValue("6");
    expect(screen.getByLabelText("Aðeins fyrir innskráða")).not.toBeChecked();
  });

  it("keeps typed values and shows the server error when saving fails", async () => {
    mockedAxios.post.mockRejectedValue({
      response: { status: 400, data: "Ógildur hlekkur." },
    });
    renderCreatePage();

    fireEvent.change(screen.getByLabelText("Nafn"), {
      target: { value: "Hittingur" },
    });
    fireEvent.change(screen.getByLabelText("Hlekkur"), {
      target: { value: "ftp://bad" },
    });
    fireEvent.change(screen.getByLabelText("Dagsetning"), {
      target: { value: "20.11.2026" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Vista og skrá annan" })
    );

    expect(
      await screen.findByText("Ekki tókst að vista viðburð: Ógildur hlekkur.")
    ).toBeInTheDocument();
    expect(screen.queryByText("Viðburður vistaður!")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Nafn")).toHaveValue("Hittingur");
    expect(screen.getByLabelText("Hlekkur")).toHaveValue("ftp://bad");
    expect(screen.getByLabelText("Dagsetning")).toHaveValue("20.11.2026");
  });

  it("signs out on 401 when saving and never shows success", async () => {
    mockedAxios.post.mockRejectedValue({ response: { status: 401 } });
    const { setAuthTokens } = renderCreatePage();

    fireEvent.change(screen.getByLabelText("Nafn"), {
      target: { value: "Hittingur" },
    });
    fireEvent.change(screen.getByLabelText("Dagsetning"), {
      target: { value: "20.11.2026" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Vista og skrá annan" })
    );

    expect(await screen.findByTestId("login-page")).toHaveTextContent(
      "Login from: /events/new"
    );
    expect(setAuthTokens).toHaveBeenCalledTimes(1);
    expect(setAuthTokens).toHaveBeenCalledWith();
    expect(screen.queryByText("Viðburður vistaður!")).not.toBeInTheDocument();
    expect(screen.queryByText("Front page")).not.toBeInTheDocument();
  });

  it("guards against fast double submission", async () => {
    let resolvePost: ((value: unknown) => void) | undefined;
    mockedAxios.post.mockReturnValue(
      new Promise((resolve) => {
        resolvePost = resolve;
      })
    );
    renderCreatePage();

    fireEvent.change(screen.getByLabelText("Nafn"), {
      target: { value: "Tvísmellur" },
    });
    fireEvent.change(screen.getByLabelText("Dagsetning"), {
      target: { value: "20.11.2026" },
    });

    const saveButton = screen.getByRole("button", { name: "Vista" });
    fireEvent.click(saveButton);
    fireEvent.click(saveButton);
    fireEvent.click(
      screen.getByRole("button", { name: "Vista og skrá annan" })
    );

    await waitFor(() => expect(mockedAxios.post).toHaveBeenCalledTimes(1));
    resolvePost?.({ data: { id: 99, name: "Tvísmellur" } });
    expect(await screen.findByText("Front page")).toBeInTheDocument();
    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
  });
});
