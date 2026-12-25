import { render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../context/auth";
import Events from ".";
import SingleEvent from "./singleEvent";
import { formatEventFullDate } from "./utils/eventDisplay";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({
  get: () => "http://localhost:7072",
}));

const mockedAxios = axios as jest.Mocked<typeof axios>;
const NOW = new Date("2027-01-10T12:00:00Z");

const dinner = {
  id: 7,
  name: "Matar- og rauðvínskvöld",
  description: "Fyrsta lína\nönnur lína",
  location: "Hverfisgatan",
  link: "https://example.com/event",
  date: "2027-01-23T18:00:00",
};

const renderPage = (path: string) => {
  const setAuthTokens = jest.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <AuthContext.Provider
          value={{ authTokens: { token: "jwt" }, setAuthTokens }}
        >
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

const rejectWith = (status: number) =>
  mockedAxios.get.mockRejectedValue(
    Object.assign(new Error(`Status ${status}`), { response: { status } })
  );

beforeEach(() => jest.clearAllMocks());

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
    mockedAxios.get.mockResolvedValue({ data: dinner });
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
    mockedAxios.get.mockResolvedValueOnce({
      data: { ...dinner, link: "/hardhead/250" },
    });
    renderPage("/events/7");
    const link = await screen.findByRole("link", { name: "Opna hlekk" });
    expect(link).toHaveAttribute("href", "/hardhead/250");
    expect(link).not.toHaveAttribute("target");
  });

  it("leaves out an unsafe link", async () => {
    mockedAxios.get.mockResolvedValue({
      data: { ...dinner, link: "//evil.example/x" },
    });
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
