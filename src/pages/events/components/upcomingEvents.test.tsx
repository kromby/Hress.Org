import { act, render, screen, waitFor, within } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../../context/auth";
import { EventItem } from "../../../types/event";
import {
  classifyEventLink,
  formatEventDayLabel,
  formatEventTime,
  parseWallClockDate,
  WallClockDate,
} from "../utils/eventDisplay";
import UpcomingEvents from "./upcomingEvents";
import EventList from "./eventList";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({
  get: () => "http://localhost:7072",
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;

const SCRIPT_LINK = ["javascript", "alert(1)"].join(":");

const parseDate = (value: string): WallClockDate => {
  const parsed = parseWallClockDate(value);
  if (!parsed) {
    throw new Error(`Not a date: ${value}`);
  }
  return parsed;
};

const renderUpcoming = ({
  token,
  now = new Date("2026-01-10T12:00:00Z"),
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  }),
}: {
  token?: string;
  now?: Date;
  queryClient?: QueryClient;
} = {}) =>
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AuthContext.Provider
          value={{
            authTokens: token ? { token } : undefined,
            setAuthTokens: jest.fn(),
          }}
        >
          <UpcomingEvents now={now} />
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>
  );

// Renders and waits until the request has finished and its outcome is on the page.
const renderSettled = async (status: "success" | "error") => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const { container } = renderUpcoming({ queryClient });
  await waitFor(() =>
    expect(queryClient.getQueryCache().getAll()[0].state.status).toBe(status)
  );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return container;
};

describe("eventDisplay utilities", () => {
  it("parses wall-clock strings without timezone shifting", () => {
    expect(parseWallClockDate("2026-11-20T20:30:00")).toEqual({
      year: 2026,
      month: 11,
      day: 20,
      hour: 20,
      minute: 30,
      second: 0,
      dayKey: "2026-11-20",
    });
    expect(parseWallClockDate("2026-01-05T00:00:00")).toEqual({
      year: 2026,
      month: 1,
      day: 5,
      hour: 0,
      minute: 0,
      second: 0,
      dayKey: "2026-01-05",
    });
    expect(parseWallClockDate("not-a-date")).toBeNull();
    expect(parseWallClockDate("2026-02-30T10:00:00")).toBeNull();
  });

  it("computes today and tomorrow using Iceland (UTC) calendar day", () => {
    const justAfterUtcMidnight = new Date("2026-11-20T00:15:00Z");
    const justBeforeUtcMidnight = new Date("2026-11-19T23:45:00Z");
    const nov20 = parseDate("2026-11-20T20:00:00");
    const nov21 = parseDate("2026-11-21T00:00:00");
    const jan14 = parseDate("2027-01-14T18:00:00");

    expect(formatEventDayLabel(nov20, justAfterUtcMidnight)).toEqual({
      label: "Í dag",
      isToday: true,
    });
    expect(formatEventDayLabel(nov21, justAfterUtcMidnight)).toEqual({
      label: "Á morgun",
      isToday: false,
    });
    expect(formatEventDayLabel(jan14, justAfterUtcMidnight)).toEqual({
      label: "14. janúar",
      isToday: false,
    });

    // At 23:45 UTC on Nov 19, Nov 20 is still tomorrow in Iceland.
    expect(formatEventDayLabel(nov20, justBeforeUtcMidnight)).toEqual({
      label: "Á morgun",
      isToday: false,
    });
  });

  it("handles year boundary for tomorrow in UTC", () => {
    const newYearsEve = new Date("2026-12-31T23:30:00Z");
    const newYearsDay = parseDate("2027-01-01T15:00:00");
    expect(formatEventDayLabel(newYearsDay, newYearsEve)).toEqual({
      label: "Á morgun",
      isToday: false,
    });
  });

  it("omits midnight time and formats non-midnight time", () => {
    expect(formatEventTime({ date: "2026-11-20T00:00:00" })).toBeNull();
    expect(
      formatEventTime({
        date: "2026-11-20T00:00:00",
        startTimeString: "00:00",
      })
    ).toBeNull();
    expect(
      formatEventTime({
        date: "2026-11-20T20:00:00",
        startTimeString: "20:00",
      })
    ).toBe("20:00");
    expect(
      formatEventTime({
        date: "2026-11-20T09:05:00",
      })
    ).toBe("09:05");
  });

  it("only allows http(s) and single-slash relative links", () => {
    expect(classifyEventLink("https://example.com/a?x=1")).toEqual({
      kind: "external",
      href: "https://example.com/a?x=1",
    });
    expect(classifyEventLink("HTTP://EXAMPLE.IS/Test")).toEqual({
      kind: "external",
      href: "HTTP://EXAMPLE.IS/Test",
    });
    expect(classifyEventLink("/hardhead/250")).toEqual({
      kind: "internal",
      href: "/hardhead/250",
    });
    expect(classifyEventLink("/")).toEqual({
      kind: "internal",
      href: "/",
    });

    expect(classifyEventLink("//evil.com/path")).toBeNull();
    expect(classifyEventLink("/\\evil.com/path")).toBeNull();
    expect(classifyEventLink("/\t/evil.com/path")).toBeNull();
    expect(classifyEventLink("/\n/evil.com/path")).toBeNull();
    expect(classifyEventLink(SCRIPT_LINK)).toBeNull();
    expect(classifyEventLink("data:text/html,<b>x</b>")).toBeNull();
    expect(classifyEventLink("mailto:test@example.com")).toBeNull();
    expect(classifyEventLink("ftp://example.com/file")).toBeNull();
    expect(classifyEventLink("www.example.com")).toBeNull();
    expect(classifyEventLink("relative/path")).toBeNull();
    expect(classifyEventLink("   ")).toBeNull();
    expect(classifyEventLink(null)).toBeNull();
  });
});

describe("UpcomingEvents", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders events grouped by day in date order with bold 'Í dag'", async () => {
    const events: EventItem[] = [
      {
        id: 3,
        name: "Bíókvöld",
        description: "Nýja myndin",
        location: "Smárabíó",
        date: "2026-01-14T21:00:00",
        startTimeString: "21:00",
        isPublic: true,
      },
      {
        id: 2,
        name: "Ganga á Esju",
        location: "Esjustofa",
        date: "2026-01-11T00:00:00",
        isPublic: true,
      },
      {
        id: 1,
        name: "Harðhaus #250",
        description: "Hittumst stundvíslega",
        location: "Bláskógar 3",
        date: "2026-01-10T20:00:00",
        startTimeString: "20:00",
        isPublic: true,
      },
      {
        id: 4,
        name: "Upphitun",
        date: "2026-01-10T18:30:00",
        startTimeString: "18:30",
        isPublic: true,
      },
    ];
    mockedAxios.get.mockResolvedValue({ data: events });

    renderUpcoming({ now: new Date("2026-01-10T12:00:00Z") });

    const box = await screen.findByTestId("upcoming-events");
    expect(
      within(box).getByRole("heading", { level: 3, name: "Á döfinni" })
    ).toBeInTheDocument();

    const dayHeadings = within(box).getAllByRole("heading", { level: 4 });
    expect(dayHeadings.map((h) => h.textContent)).toEqual([
      "Í dag",
      "Á morgun",
      "14. janúar",
    ]);
    expect(dayHeadings[0].querySelector("strong")).toHaveTextContent("Í dag");
    expect(dayHeadings[1].querySelector("strong")).toBeNull();
    expect(dayHeadings[2].querySelector("strong")).toBeNull();

    const items = within(box).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveTextContent("18:30");
    expect(items[0]).toHaveTextContent("Upphitun");
    expect(items[1]).toHaveTextContent("20:00");
    expect(items[1]).toHaveTextContent("Harðhaus #250");
    expect(items[1]).toHaveTextContent("Hittumst stundvíslega");
    expect(items[1]).toHaveTextContent("(Bláskógar 3)");
    expect(items[2]).toHaveTextContent("Ganga á Esju");
    expect(items[2]).toHaveTextContent("(Esjustofa)");
    expect(items[2]).not.toHaveTextContent("00:00");
    expect(items[3]).toHaveTextContent("21:00");
    expect(items[3]).toHaveTextContent("Bíókvöld");
    expect(items[3]).toHaveTextContent("Nýja myndin");
    expect(items[3]).toHaveTextContent("(Smárabíó)");
  });

  it("renders external links in a new tab, relative links via router, and unsafe links as plain text", async () => {
    const events: EventItem[] = [
      {
        id: 1,
        name: "Ytri hlekkur",
        link: "https://example.com/event",
        date: "2026-01-10T19:00:00",
        startTimeString: "19:00",
      },
      {
        id: 2,
        name: "Innri hlekkur",
        link: "/hardhead/250",
        date: "2026-01-10T20:00:00",
        startTimeString: "20:00",
      },
      {
        id: 3,
        name: "Ógildur hlekkur",
        link: SCRIPT_LINK,
        date: "2026-01-10T21:00:00",
        startTimeString: "21:00",
      },
      {
        id: 4,
        name: "Tvöfalt skástrik",
        link: "//evil.example/x",
        date: "2026-01-10T22:00:00",
        startTimeString: "22:00",
      },
    ];
    mockedAxios.get.mockResolvedValue({ data: events });

    renderUpcoming({ now: new Date("2026-01-10T12:00:00Z") });

    const externalLink = await screen.findByRole("link", {
      name: "Ytri hlekkur",
    });
    expect(externalLink).toHaveAttribute("href", "https://example.com/event");
    expect(externalLink).toHaveAttribute("target", "_blank");
    expect(externalLink).toHaveAttribute("rel", "noopener noreferrer");

    const internalLink = screen.getByRole("link", { name: "Innri hlekkur" });
    expect(internalLink).toHaveAttribute("href", "/hardhead/250");
    expect(internalLink).not.toHaveAttribute("target");

    expect(screen.getByText("Ógildur hlekkur")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Ógildur hlekkur" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("Tvöfalt skástrik")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Tvöfalt skástrik" })
    ).not.toBeInTheDocument();
  });

  it("renders all event text as plain text without HTML injection", async () => {
    const events: EventItem[] = [
      {
        id: 1,
        name: "<b>Fyrirsögn</b>",
        description: "<script>alert(1)</script>",
        location: "<i>Salur</i>",
        date: "2026-01-10T20:00:00",
        startTimeString: "20:00",
      },
    ];
    mockedAxios.get.mockResolvedValue({ data: events });

    const { container } = renderUpcoming({
      now: new Date("2026-01-10T12:00:00Z"),
    });

    await screen.findByTestId("upcoming-events");
    expect(screen.getByText("<b>Fyrirsögn</b>")).toBeInTheDocument();
    expect(screen.getByText("<script>alert(1)</script>")).toBeInTheDocument();
    expect(screen.getByText("(<i>Salur</i>)")).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect(container.querySelector("i")).toBeNull();
  });

  it("shows nothing when there are no events", async () => {
    mockedAxios.get.mockResolvedValue({ data: [] });

    const container = await renderSettled("success");

    expect(container).toBeEmptyDOMElement();
  });

  it("shows nothing when the request fails", async () => {
    mockedAxios.get.mockRejectedValue(new Error("Network error"));

    const container = await renderSettled("error");

    expect(container).toBeEmptyDOMElement();
  });

  it("shows private events only while logged in and drops them on logout", async () => {
    const publicOnly: EventItem[] = [
      {
        id: 1,
        name: "Opinn viðburður",
        date: "2026-01-10T20:00:00",
        startTimeString: "20:00",
        isPublic: true,
      },
    ];
    const withPrivate: EventItem[] = [
      ...publicOnly,
      {
        id: 2,
        name: "Lokaður hittingur",
        date: "2026-01-11T19:00:00",
        startTimeString: "19:00",
      },
    ];

    mockedAxios.get
      .mockResolvedValueOnce({ data: publicOnly })
      .mockResolvedValueOnce({ data: withPrivate })
      .mockResolvedValueOnce({ data: publicOnly });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const now = new Date("2026-01-10T12:00:00Z");

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AuthContext.Provider
            value={{ authTokens: undefined, setAuthTokens: jest.fn() }}
          >
            <UpcomingEvents now={now} />
          </AuthContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("Opinn viðburður")).toBeInTheDocument();
    expect(screen.queryByText("Lokaður hittingur")).not.toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AuthContext.Provider
            value={{
              authTokens: { token: "jwt-member" },
              setAuthTokens: jest.fn(),
            }}
          >
            <UpcomingEvents now={now} />
          </AuthContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("Lokaður hittingur")).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AuthContext.Provider
            value={{ authTokens: undefined, setAuthTokens: jest.fn() }}
          >
            <UpcomingEvents now={now} />
          </AuthContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(await screen.findByText("Opinn viðburður")).toBeInTheDocument();
    expect(screen.queryByText("Lokaður hittingur")).not.toBeInTheDocument();
    expect(mockedAxios.get).toHaveBeenCalledTimes(3);
  });

  it("supports an optional per-event action renderer on EventList for reuse", () => {
    const events: EventItem[] = [
      {
        id: 7,
        name: "Fundur",
        date: "2026-01-10T18:00:00",
        startTimeString: "18:00",
      },
    ];

    render(
      <MemoryRouter>
        <EventList
          events={events}
          now={new Date("2026-01-10T12:00:00Z")}
          renderEventAction={(event) => <span>action-{event.id}</span>}
        />
      </MemoryRouter>
    );

    expect(screen.getByText("Fundur")).toBeInTheDocument();
    expect(screen.getByText("action-7")).toBeInTheDocument();
  });
});
