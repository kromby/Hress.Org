import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import axios from "axios";
import {
  Link,
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../context/auth";
import { EventDetail, EventItem } from "../../types/event";
import EventEdit from "./eventEdit";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({
  get: () => "http://localhost:7072",
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;

const httpError = (status: number, data?: unknown) =>
  Object.assign(new Error(`Status ${status}`), { response: { status, data } });

// Finishes a pending request and waits for the page to show the outcome.
const settle = (finish: () => void) =>
  act(() => {
    finish();
    return Promise.resolve();
  });

const LoginProbe = () => {
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "";
  return <p data-testid="login-page">Login from: {from}</p>;
};

const renderEventsRoute = ({
  initialPath = "/events/new",
  token = "jwt-token",
  setAuthTokens = jest.fn(),
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  }),
}: {
  initialPath?: string;
  token?: string | null;
  setAuthTokens?: jest.Mock;
  queryClient?: QueryClient;
} = {}) => ({
  setAuthTokens,
  queryClient,
  ...render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AuthContext.Provider
          value={{
            authTokens: token ? { token } : undefined,
            setAuthTokens,
          }}
        >
          <Link to="/other">Leave</Link>
          <Routes>
            <Route path="/other" element={<p>Other page</p>} />
            <Route path="/" element={<p>Front page</p>} />
            <Route path="/events/new" element={<EventEdit />} />
            <Route path="/events/:id/edit" element={<EventEdit />} />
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
    mockedAxios.get.mockResolvedValue({ data: [] });
  });

  it("redirects logged-out users to login with state.from set to /events/new", async () => {
    renderEventsRoute({ initialPath: "/events/new", token: null });

    expect(await screen.findByTestId("login-page")).toHaveTextContent(
      "Login from: /events/new"
    );
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  it("validates required name and date and clears errors when edited", async () => {
    renderEventsRoute();

    fireEvent.click(screen.getByRole("button", { name: "Vista" }));

    const nameError = await screen.findByText("Nafn vantar.");
    const dateError = screen.getByText("Dagsetning vantar eða er ekki gild.");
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
    expect(
      screen.queryByText("Dagsetning vantar eða er ekki gild.")
    ).not.toBeInTheDocument();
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
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");
    renderEventsRoute({ queryClient });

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
    renderEventsRoute();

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
    renderEventsRoute();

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
    mockedAxios.post.mockRejectedValue(httpError(400, "Ógildur hlekkur."));
    renderEventsRoute();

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
    mockedAxios.post.mockRejectedValue(httpError(401));
    const { setAuthTokens } = renderEventsRoute();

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
    renderEventsRoute();

    fireEvent.change(screen.getByLabelText("Nafn"), {
      target: { value: "Tvísmellur" },
    });
    fireEvent.change(screen.getByLabelText("Dagsetning"), {
      target: { value: "20.11.2026" },
    });

    const saveButton = screen.getByRole("button", { name: "Vista" });
    const saveAnother = screen.getByRole("button", {
      name: "Vista og skrá annan",
    });
    // In one act, so the buttons aren't disabled yet at the second click.
    act(() => {
      saveButton.click();
      saveAnother.click();
    });

    await waitFor(() => expect(mockedAxios.post).toHaveBeenCalledTimes(1));
    resolvePost?.({ data: { id: 99, name: "Tvísmellur" } });
    expect(await screen.findByText("Front page")).toBeInTheDocument();
    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
  });

  it("shows all upcoming events (including not yet shown) beside the create form with edit links", async () => {
    const upcoming: EventItem[] = [
      {
        id: 10,
        name: "Næsti fundur",
        date: "2026-11-20T20:00:00",
        startTimeString: "20:00",
        isPublic: true,
      },
      {
        id: 20,
        name: "Árshátíð (ekki enn á forsíðu)",
        date: "2027-02-14T19:00:00",
        startTimeString: "19:00",
      },
    ];
    mockedAxios.get.mockResolvedValue({ data: upcoming });

    renderEventsRoute({ initialPath: "/events/new" });

    const list = await screen.findByTestId("manage-events-list");
    expect(
      await within(list).findByText("Árshátíð (ekki enn á forsíðu)")
    ).toBeInTheDocument();
    expect(mockedAxios.get).toHaveBeenCalledWith(
      "http://localhost:7072/api/events?includeNotShown=true",
      { headers: { "X-Custom-Authorization": "token jwt-token" } }
    );

    const editLink = within(list).getByRole("link", {
      name: "Breyta Árshátíð (ekki enn á forsíðu)",
    });
    expect(editLink).toHaveAttribute("href", "/events/20/edit");
  });
});

describe("EventEdit (/events/:id/edit)", () => {
  const event10: EventDetail = {
    id: 10,
    name: "Gamall viðburður",
    description: "Upprunaleg lýsing",
    location: "Salur A",
    link: "/hardhead/250",
    date: "2026-03-31T20:00:00",
    startTimeString: "20:00",
    // Omitted isPublic means private.
    shownFrom: "2026-03-25T00:00:00",
    insertedBy: 2630,
  };

  const event20: EventDetail = {
    id: 20,
    name: "Seinni viðburður",
    description: "Önnur lýsing",
    location: "Salur B",
    link: "https://example.com/party",
    date: "2026-11-20T00:00:00",
    isPublic: true,
    // 180+ days before -> clamped to 90.
    shownFrom: "2026-05-01T00:00:00",
    insertedBy: 2630,
  };

  const upcomingList: EventItem[] = [
    {
      id: 10,
      name: "Gamall viðburður",
      date: "2026-03-31T20:00:00",
      startTimeString: "20:00",
    },
    {
      id: 20,
      name: "Seinni viðburður",
      date: "2026-11-20T00:00:00",
      isPublic: true,
    },
  ];

  const mockByUrl = (
    overrides: Record<string, () => Promise<unknown>> = {}
  ) => {
    mockedAxios.get.mockImplementation((url: string) => {
      if (url in overrides) {
        return overrides[url]() as Promise<never>;
      }
      if (url.endsWith("/api/events?includeNotShown=true")) {
        return Promise.resolve({ data: upcomingList });
      }
      if (url.endsWith("/api/events/10")) {
        return Promise.resolve({ data: event10 });
      }
      if (url.endsWith("/api/events/20")) {
        return Promise.resolve({ data: event20 });
      }
      return Promise.reject(httpError(404));
    });
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockByUrl();
  });

  it("redirects logged-out users to login with state.from pointing back to the same event", async () => {
    renderEventsRoute({ initialPath: "/events/10/edit", token: null });

    expect(await screen.findByTestId("login-page")).toHaveTextContent(
      "Login from: /events/10/edit"
    );
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });

  it("prefills all fields from GET /api/events/{id}, hides 'Vista og skrá annan', and saves via PUT", async () => {
    mockedAxios.put.mockResolvedValue({
      data: { ...event10, name: "Breytt heiti", isPublic: true },
    });
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");

    renderEventsRoute({ initialPath: "/events/10/edit", queryClient });

    expect(await screen.findByLabelText("Nafn")).toHaveValue(
      "Gamall viðburður"
    );
    expect(screen.getByLabelText("Lýsing")).toHaveValue("Upprunaleg lýsing");
    expect(screen.getByLabelText("Staðsetning")).toHaveValue("Salur A");
    expect(screen.getByLabelText("Hlekkur")).toHaveValue("/hardhead/250");
    expect(screen.getByLabelText("Dagsetning")).toHaveValue("31.03.2026");
    expect(screen.getByLabelText("Klukkan (valfrjálst)")).toHaveValue("20:00");
    expect(screen.getByLabelText("Sýna dögum áður")).toHaveValue("6");
    expect(screen.getByLabelText("Aðeins fyrir innskráða")).toBeChecked();
    expect(
      screen.queryByRole("button", { name: "Vista og skrá annan" })
    ).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Nafn"), {
      target: { value: "Breytt heiti" },
    });
    fireEvent.click(screen.getByLabelText("Aðeins fyrir innskráða"));
    fireEvent.click(screen.getByRole("button", { name: "Vista breytingar" }));

    await waitFor(() =>
      expect(mockedAxios.put).toHaveBeenCalledWith(
        "http://localhost:7072/api/events/10",
        {
          name: "Breytt heiti",
          description: "Upprunaleg lýsing",
          location: "Salur A",
          link: "/hardhead/250",
          date: "2026-03-31T20:00:00",
          daysShownBefore: 6,
          isPublic: true,
        },
        { headers: { "X-Custom-Authorization": "token jwt-token" } }
      )
    );
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["events"] });
    expect(await screen.findByText("Front page")).toBeInTheDocument();
  });

  it("clamps old events whose shownFrom is outside 1-90 days and leaves midnight time empty", async () => {
    renderEventsRoute({ initialPath: "/events/20/edit" });

    expect(await screen.findByLabelText("Nafn")).toHaveValue(
      "Seinni viðburður"
    );
    expect(screen.getByLabelText("Dagsetning")).toHaveValue("20.11.2026");
    expect(screen.getByLabelText("Klukkan (valfrjálst)")).toHaveValue("");
    expect(screen.getByLabelText("Sýna dögum áður")).toHaveValue("90");
    expect(screen.getByLabelText("Aðeins fyrir innskráða")).not.toBeChecked();
  });

  it("saves the typed day, and refuses a date it can't read instead of keeping the old one", async () => {
    mockedAxios.put.mockResolvedValue({ data: event10 });
    renderEventsRoute({ initialPath: "/events/10/edit" });
    const dateInput = await screen.findByLabelText("Dagsetning");

    for (const unreadable of ["31.11.2026", "05/12/2026", "2026-11-20"]) {
      fireEvent.change(dateInput, { target: { value: unreadable } });
      fireEvent.click(screen.getByRole("button", { name: "Vista breytingar" }));
      expect(
        screen.getByText("Dagsetning vantar eða er ekki gild.")
      ).toBeInTheDocument();
    }
    expect(mockedAxios.put).not.toHaveBeenCalled();

    fireEvent.change(dateInput, { target: { value: "5.12.2026" } });
    fireEvent.click(screen.getByRole("button", { name: "Vista breytingar" }));

    expect(await screen.findByText("Front page")).toBeInTheDocument();
    expect(mockedAxios.put.mock.calls[0][1]).toMatchObject({
      date: "2026-12-05T20:00:00",
    });
  });

  it("refuses a half-filled time instead of saving no time", async () => {
    renderEventsRoute({ initialPath: "/events/10/edit" });
    const timeInput = await screen.findByLabelText("Klukkan (valfrjálst)");

    // Browsers give "20:--" the value "" and flag it as bad input.
    fireEvent.change(timeInput, { target: { value: "" } });
    Object.defineProperty(timeInput, "validity", {
      value: { badInput: true },
    });
    fireEvent.click(screen.getByRole("button", { name: "Vista breytingar" }));

    expect(
      screen.getByText("Tímasetningin er ekki fyllt út að fullu.")
    ).toBeInTheDocument();
    expect(mockedAxios.put).not.toHaveBeenCalled();
  });

  it("locks the form and the links to other events while saving", async () => {
    let rejectPut: ((reason: unknown) => void) | undefined;
    mockedAxios.put.mockReturnValue(
      new Promise((_, reject) => {
        rejectPut = reject;
      })
    );
    renderEventsRoute({ initialPath: "/events/10/edit" });
    await screen.findByLabelText("Nafn");
    await screen.findByRole("link", { name: "Breyta Seinni viðburður" });

    fireEvent.click(screen.getByRole("button", { name: "Vista breytingar" }));

    await waitFor(() => expect(screen.getByLabelText("Nafn")).toBeDisabled());
    expect(screen.getByLabelText("Dagsetning")).toBeDisabled();
    expect(
      screen.queryByRole("link", { name: "Breyta Seinni viðburður" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Nýr viðburður" })
    ).not.toBeInTheDocument();

    await settle(() => rejectPut?.(new Error("Network Error")));

    expect(screen.getByLabelText("Nafn")).toBeEnabled();
    expect(
      screen.getByRole("link", { name: "Breyta Seinni viðburður" })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Óvænt villa kom upp. Reyndu aftur./)
    ).toBeInTheDocument();
  });

  it("doesn't go to the front page when the user has left before the save finishes", async () => {
    let resolvePut: ((value: unknown) => void) | undefined;
    mockedAxios.put.mockReturnValue(
      new Promise((resolve) => {
        resolvePut = resolve;
      })
    );
    renderEventsRoute({ initialPath: "/events/10/edit" });
    await screen.findByLabelText("Nafn");
    fireEvent.click(screen.getByRole("button", { name: "Vista breytingar" }));
    await waitFor(() => expect(mockedAxios.put).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("link", { name: "Leave" }));
    await settle(() => resolvePut?.({ data: event10 }));

    expect(screen.getByText("Other page")).toBeInTheDocument();
  });

  it("signs out but stays put when the user has left before the save gives 401", async () => {
    let rejectPut: ((reason: unknown) => void) | undefined;
    mockedAxios.put.mockReturnValue(
      new Promise((_, reject) => {
        rejectPut = reject;
      })
    );
    const { setAuthTokens } = renderEventsRoute({
      initialPath: "/events/10/edit",
    });
    await screen.findByLabelText("Nafn");
    fireEvent.click(screen.getByRole("button", { name: "Vista breytingar" }));
    await waitFor(() => expect(mockedAxios.put).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("link", { name: "Leave" }));
    await settle(() => rejectPut?.(httpError(401)));

    expect(setAuthTokens).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Other page")).toBeInTheDocument();
  });

  it("loads the new event cleanly when switching from one event to another in the list", async () => {
    renderEventsRoute({ initialPath: "/events/10/edit" });

    expect(await screen.findByLabelText("Nafn")).toHaveValue(
      "Gamall viðburður"
    );
    fireEvent.change(screen.getByLabelText("Nafn"), {
      target: { value: "Óvistaðar breytingar" },
    });

    const list = screen.getByTestId("manage-events-list");
    fireEvent.click(
      within(list).getByRole("link", { name: "Breyta Seinni viðburður" })
    );

    expect(await screen.findByLabelText("Nafn")).toHaveValue(
      "Seinni viðburður"
    );
    expect(screen.getByLabelText("Lýsing")).toHaveValue("Önnur lýsing");
    expect(screen.getByLabelText("Staðsetning")).toHaveValue("Salur B");
    expect(screen.getByLabelText("Klukkan (valfrjálst)")).toHaveValue("");
    expect(screen.getByLabelText("Sýna dögum áður")).toHaveValue("90");
    expect(screen.getByLabelText("Aðeins fyrir innskráða")).not.toBeChecked();
  });

  it("ignores a late response from the previous event after switching to another event", async () => {
    let resolveEvent10: ((value: unknown) => void) | undefined;
    mockByUrl({
      "http://localhost:7072/api/events/10": () =>
        new Promise((resolve) => {
          resolveEvent10 = resolve;
        }),
    });

    renderEventsRoute({ initialPath: "/events/10/edit" });

    expect(await screen.findByText("Sæki viðburð...")).toBeInTheDocument();
    const list = screen.getByTestId("manage-events-list");
    const link20 = await within(list).findByRole("link", {
      name: "Breyta Seinni viðburður",
    });
    fireEvent.click(link20);

    expect(await screen.findByLabelText("Nafn")).toHaveValue(
      "Seinni viðburður"
    );

    // Now the earlier event 10 request resolves late; it must not overwrite event 20.
    await settle(() => {
      resolveEvent10?.({ data: event10 });
    });

    expect(screen.getByLabelText("Nafn")).toHaveValue("Seinni viðburður");
    expect(screen.getByLabelText("Staðsetning")).toHaveValue("Salur B");
  });

  it("does not overwrite what the user is typing when a background refetch occurs", async () => {
    let fetchCount = 0;
    mockByUrl({
      "http://localhost:7072/api/events/10": () => {
        fetchCount += 1;
        return Promise.resolve({
          data: {
            ...event10,
            name: fetchCount === 1 ? "Gamall viðburður" : "Endursótt nafn",
          },
        });
      },
    });
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    renderEventsRoute({ initialPath: "/events/10/edit", queryClient });

    expect(await screen.findByLabelText("Nafn")).toHaveValue(
      "Gamall viðburður"
    );
    fireEvent.change(screen.getByLabelText("Nafn"), {
      target: { value: "Það sem ég er að skrifa" },
    });

    await act(async () => {
      await queryClient.refetchQueries({
        queryKey: ["events", "detail", 10, "jwt-token"],
      });
    });

    expect(fetchCount).toBeGreaterThanOrEqual(2);
    expect(screen.getByLabelText("Nafn")).toHaveValue(
      "Það sem ég er að skrifa"
    );
  });

  it("shows a message instead of an empty form for an unknown id (404)", async () => {
    renderEventsRoute({ initialPath: "/events/9999/edit" });

    expect(
      await screen.findByText("Viðburður fannst ekki.")
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Nafn")).not.toBeInTheDocument();
  });

  it("shows a message instead of an empty form for non-numeric or invalid ids without fetching", async () => {
    renderEventsRoute({ initialPath: "/events/abc/edit" });

    expect(
      await screen.findByText("Viðburður fannst ekki.")
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Nafn")).not.toBeInTheDocument();
    expect(mockedAxios.get).not.toHaveBeenCalledWith(
      expect.stringContaining("/api/events/abc"),
      expect.anything()
    );
  });

  it("signs out on 401 when loading an event and returns to the same event after login", async () => {
    mockByUrl({
      "http://localhost:7072/api/events/10": () =>
        Promise.reject(httpError(401)),
    });
    const { setAuthTokens } = renderEventsRoute({
      initialPath: "/events/10/edit",
    });

    expect(await screen.findByTestId("login-page")).toHaveTextContent(
      "Login from: /events/10/edit"
    );
    expect(setAuthTokens).toHaveBeenCalledTimes(1);
    expect(setAuthTokens).toHaveBeenCalledWith();
  });

  it("signs out on 401 when saving edits and keeps typed input on non-401 failures", async () => {
    mockedAxios.put
      .mockRejectedValueOnce(httpError(400, "Dagsetning er ógild."))
      .mockRejectedValueOnce(httpError(401));
    const { setAuthTokens } = renderEventsRoute({
      initialPath: "/events/10/edit",
    });

    expect(await screen.findByLabelText("Nafn")).toHaveValue(
      "Gamall viðburður"
    );
    fireEvent.change(screen.getByLabelText("Nafn"), {
      target: { value: "Uppfært nafn" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Vista breytingar" }));
    expect(
      await screen.findByText(
        "Ekki tókst að vista viðburð: Dagsetning er ógild."
      )
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Nafn")).toHaveValue("Uppfært nafn");
    expect(setAuthTokens).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Vista breytingar" }));
    expect(await screen.findByTestId("login-page")).toHaveTextContent(
      "Login from: /events/10/edit"
    );
    expect(setAuthTokens).toHaveBeenCalledTimes(1);
    expect(setAuthTokens).toHaveBeenCalledWith();
  });
});
