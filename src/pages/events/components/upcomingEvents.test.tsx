import type { Mocked } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../../context/auth";
import { EventItem } from "../../../types/event";
import {
  classifyEventLink,
  formatEventCountdown,
  formatEventDayLabel,
  formatEventTime,
  parseWallClockDate,
  WallClockDate,
} from "../utils/eventDisplay";
import UpcomingEvents from "./upcomingEvents";
import EventList from "./eventList";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedAxios = axios as Mocked<typeof axios>;

const SCRIPT_LINK = ["javascript", "alert(1)"].join(":");

const parseDate = (value: string): WallClockDate => {
  const parsed = parseWallClockDate(value);
  if (!parsed) {
    throw new Error(`Not a date: ${value}`);
  }
  return parsed;
};

const renderUpcoming = ({
  token = "jwt-member",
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
            authTokens: { token },
            setAuthTokens: vi.fn(),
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
    vi.clearAllMocks();
  });

  it("highlights the next event with a countdown and lists the rest by date", async () => {
    mockedAxios.get.mockResolvedValue({
      data: [
        { id: 3, name: "Harðhausabústaður", date: "2026-01-29T00:00:00" },
        { id: 2, name: "Matarboð", date: "2026-01-23T18:00:00" },
        {
          id: 1,
          name: "Bíókvöld",
          description: "Nýja myndin",
          location: "Smárabíó",
          date: "2026-01-14T21:00:00",
        },
      ],
    });

    renderUpcoming({ now: new Date("2026-01-10T12:00:00Z") });

    const box = await screen.findByTestId("upcoming-events");
    const items = within(box).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(within(items[0]).getByText("Eftir 4 daga")).toBeInTheDocument();
    expect(
      within(items[0]).getByText("14. janúar kl. 21:00")
    ).toBeInTheDocument();
    expect(within(items[0]).getByText("Smárabíó")).toBeInTheDocument();
    expect(items[0]).not.toHaveTextContent("Nýja myndin");
    expect(items[1]).toHaveTextContent(/^23\. jan\s*Matarboð$/);
    expect(items[2]).toHaveTextContent(/^29\. jan\s*Harðhausabústaður$/);
    expect(
      within(box).getByRole("link", { name: "Allir viðburðir" })
    ).toHaveAttribute("href", "/events");
  });

  it.each([
    ["2026-01-10T20:00:00", "Í dag"],
    ["2026-01-11T00:00:00", "Á morgun"],
    ["2026-01-12T00:00:00", "Eftir 2 daga"],
    ["2026-01-21T00:00:00", "Eftir 11 daga"],
    ["2026-01-31T00:00:00", "Eftir 21 dag"],
  ])("counts down to %s as '%s'", (date, expected) => {
    expect(
      formatEventCountdown(parseDate(date), new Date("2026-01-10T23:45:00Z"))
    ).toBe(expected);
  });

  it("leaves out the time when the next event has none", async () => {
    mockedAxios.get.mockResolvedValue({
      data: [{ id: 1, name: "Ganga", date: "2026-01-14T00:00:00" }],
    });
    renderUpcoming();
    expect(await screen.findByText("14. janúar")).toBeInTheDocument();
  });

  it("links the title to all events and each name to the event's own page", async () => {
    mockedAxios.get.mockResolvedValue({
      data: [
        {
          id: 7,
          name: "Hittingur",
          link: "https://example.com/event",
          date: "2026-01-10T19:00:00",
        },
      ],
    });

    renderUpcoming();

    expect(
      await screen.findByRole("link", { name: "Á næstunni" })
    ).toHaveAttribute("href", "/events");
    expect(screen.getByRole("link", { name: "Hittingur" })).toHaveAttribute(
      "href",
      "/events/7"
    );
  });

  it("renders all event text as plain text without HTML injection", async () => {
    const events: EventItem[] = [
      {
        id: 1,
        name: "<b>Fyrirsögn</b>",
        location: "<script>alert(1)</script>",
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
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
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

  it("shows events only while logged in", async () => {
    mockedAxios.get.mockResolvedValue({
      data: [{ id: 1, name: "Hittingur", date: "2026-01-10T20:00:00" }],
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const page = (token?: string) => (
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AuthContext.Provider
            value={{
              authTokens: token ? { token } : undefined,
              setAuthTokens: vi.fn(),
            }}
          >
            <UpcomingEvents now={new Date("2026-01-10T12:00:00Z")} />
          </AuthContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>
    );

    const { container, rerender } = render(page());
    expect(container).toBeEmptyDOMElement();
    expect(mockedAxios.get).not.toHaveBeenCalled();

    rerender(page("jwt-member"));
    expect(await screen.findByText("Hittingur")).toBeInTheDocument();

    rerender(page());
    expect(container).toBeEmptyDOMElement();
    expect(mockedAxios.get).toHaveBeenCalledTimes(1);
  });

  it("groups the events of EventList by day in date order with bold 'Í dag'", () => {
    render(
      <EventList
        now={new Date("2026-01-10T12:00:00Z")}
        events={[
          { id: 3, name: "Bíókvöld", date: "2026-01-14T21:00:00" },
          { id: 2, name: "Ganga", date: "2026-01-11T00:00:00" },
          {
            id: 1,
            name: "Harðhaus",
            description: "Hittumst stundvíslega",
            location: "Bláskógar 3",
            date: "2026-01-10T20:00:00",
          },
          { id: 4, name: "Upphitun", date: "2026-01-10T18:30:00" },
        ]}
      />
    );

    const days = screen.getAllByRole("heading", { level: 4 });
    expect(days.map((day) => day.textContent)).toEqual([
      "Í dag",
      "Á morgun",
      "14. janúar",
    ]);
    expect(days[0].querySelector("strong")).toHaveTextContent("Í dag");
    expect(days[1].querySelector("strong")).toBeNull();

    const items = screen.getAllByRole("listitem");
    expect(items[0]).toHaveTextContent("18:30Upphitun");
    expect(items[1]).toHaveTextContent(
      "20:00Harðhaus Hittumst stundvíslega(Bláskógar 3)"
    );
    expect(items[2]).toHaveTextContent(/^Ganga$/);
    expect(items[3]).toHaveTextContent("21:00Bíókvöld");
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
