import type { Mocked } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import axios from "axios";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../context/auth";
import { eventDetailQueryKey } from "../../hooks/useEvent";
import Events from ".";
import SingleEvent from "./singleEvent";
import { formatEventFullDate } from "./utils/eventDisplay";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedAxios = axios as Mocked<typeof axios>;
const NOW = new Date("2027-01-10T12:00:00Z");

const dinner = {
  id: 7,
  name: "Matar- og rauðvínskvöld",
  description: "Fyrsta lína\nönnur lína",
  location: "Hverfisgatan",
  link: "https://example.com/event",
  date: "2027-01-23T18:00:00",
};

const renderPage = (path: string, queryClient = new QueryClient()) => {
  const setAuthTokens = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <AuthContext.Provider
          value={{ authTokens: { token: "jwt" }, setAuthTokens }}
        >
          <Link to="/events/8">Next event</Link>
          <Routes>
            <Route path="/events" element={<Events now={NOW} />} />
            <Route path="/events/:id" element={<SingleEvent now={NOW} />} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>
  );
  return setAuthTokens;
};

// The event's page also asks who is coming and for the chat, which have their own tests.
const mockEvent = (event: unknown) =>
  mockedAxios.get.mockImplementation((url: string) =>
    Promise.resolve({ data: /\/(rsvps|messages)$/.test(url) ? [] : event })
  );

const rejectWith = (status: number) =>
  mockedAxios.get.mockRejectedValue(
    Object.assign(new Error(`Status ${status}`), { response: { status } })
  );

beforeEach(() => vi.clearAllMocks());

describe("Events (/events)", () => {
  it("lists all upcoming events in date order with links to their pages", async () => {
    mockedAxios.get.mockResolvedValue({
      data: [
        { id: 8, name: "Harðhausabústaðurinn", date: "2027-01-29T00:00:00" },
        dinner,
      ],
    });
    renderPage("/events");

    expect(await screen.findByText(/Fyrsta lína/)).toHaveClass(
      "event-description--short"
    );
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)
    ).toEqual(["Matar- og rauðvínskvöld", "Harðhausabústaðurinn"]);
    expect(screen.getByRole("link", { name: dinner.name })).toHaveAttribute(
      "href",
      "/events/7"
    );
    expect(screen.getByText("23. janúar")).toBeInTheDocument();
    expect(screen.getByText("kl. 18:00")).toBeInTheDocument();
    expect(screen.queryByText("kl. 00:00")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Skrá viðburð" })).toHaveAttribute(
      "href",
      "/events/new"
    );
    expect(mockedAxios.get.mock.calls[0][0]).toBe(
      "http://localhost:7072/api/events?includeNotShown=true"
    );
  });

  it("says so when there are no events", async () => {
    mockedAxios.get.mockResolvedValue({ data: [] });
    renderPage("/events");
    expect(
      await screen.findByText("Engir komandi viðburðir.")
    ).toBeInTheDocument();
  });

  it("shows an error when the request fails", async () => {
    rejectWith(500);
    renderPage("/events");
    expect(
      await screen.findByText("Ekki tókst að sækja viðburði.")
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Engir komandi viðburðir.")
    ).not.toBeInTheDocument();
  });
});

describe("SingleEvent (/events/:id)", () => {
  it("shows every detail with the link and the edit page", async () => {
    mockEvent(dinner);
    renderPage("/events/7");

    expect(
      await screen.findByRole("heading", { level: 2, name: dinner.name })
    ).toBeInTheDocument();
    expect(screen.getByText(/önnur lína/)).not.toHaveClass(
      "event-description--short"
    );
    expect(
      screen.getByText("Laugardagur 23. janúar 2027 kl. 18:00")
    ).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Opna hlekk" });
    expect(link).toHaveAttribute("href", "https://example.com/event");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(screen.getByRole("link", { name: "Breyta" })).toHaveAttribute(
      "href",
      "/events/7/edit"
    );
    expect(document.title).toBe("Matar- og rauðvínskvöld | Hress.Org");
  });

  it("opens links within the site in the same tab", async () => {
    mockEvent({ ...dinner, link: "/hardhead/250" });
    renderPage("/events/7");
    const link = await screen.findByRole("link", { name: "Opna hlekk" });
    expect(link).toHaveAttribute("href", "/hardhead/250");
    expect(link).not.toHaveAttribute("target");
  });

  it("keeps a slow answer to one event away from the next one", async () => {
    mockedAxios.get.mockImplementation((url: string) => {
      const id = Number(url.split("/")[5]);
      return Promise.resolve({
        data: /\/(rsvps|messages)$/.test(url)
          ? []
          : { ...dinner, id, name: `Nr. ${id}` },
      });
    });
    let finishSave: (value: unknown) => void = () => undefined;
    mockedAxios.put.mockReturnValue(
      new Promise((resolve) => {
        finishSave = resolve;
      })
    );
    // Already cached, as after editing it, so the page goes straight from one event to the other.
    const queryClient = new QueryClient();
    queryClient.setQueryData(eventDetailQueryKey(8, "jwt"), {
      ...dinner,
      id: 8,
      name: "Nr. 8",
    });
    renderPage("/events/7", queryClient);
    fireEvent.click(await screen.findByRole("button", { name: "Mæti" }));
    await waitFor(() => expect(mockedAxios.put).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("link", { name: "Next event" }));
    await screen.findByRole("heading", { level: 2, name: "Nr. 8" });
    await screen.findByText("Enginn hefur svarað ennþá.");
    await act(async () => {
      finishSave({
        data: [{ user: { id: 1, username: "Anna" }, answer: "yes" }],
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(screen.getByText("Enginn hefur svarað ennþá.")).toBeInTheDocument();
    expect(screen.queryByText("Anna")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mæti" })).toBeEnabled();
  });

  it("leaves out an unsafe link", async () => {
    mockEvent({ ...dinner, link: "//evil.example/x" });
    renderPage("/events/7");
    await screen.findByRole("link", { name: "Breyta" });
    expect(
      screen.queryByRole("link", { name: "Opna hlekk" })
    ).not.toBeInTheDocument();
  });

  it("says when the event doesn't exist", async () => {
    rejectWith(404);
    renderPage("/events/7");
    expect(
      await screen.findByText("Viðburður fannst ekki.")
    ).toBeInTheDocument();
  });

  it("asks the API nothing for an invalid id", () => {
    renderPage("/events/abc");
    expect(screen.getByText("Viðburður fannst ekki.")).toBeInTheDocument();
    expect(mockedAxios.get).not.toHaveBeenCalled();
  });
});

it.each(["/events", "/events/7"])(
  "drops a rejected token on %s",
  async (path) => {
    rejectWith(401);
    const setAuthTokens = renderPage(path);
    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  }
);

it("formats the full date without a time at midnight", () => {
  expect(formatEventFullDate({ date: "2027-01-29T00:00:00" })).toBe(
    "Föstudagur 29. janúar 2027"
  );
});
