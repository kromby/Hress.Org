import type { Mocked } from "vitest";
import {
  act,
  configure,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../context/auth";
import EventEdit from "./eventEdit";
import SingleEvent from "./singleEvent";

// The whole form is rendered, which is slow on a busy machine.
configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 20000 });

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedAxios = axios as Mocked<typeof axios>;

const options = [
  {
    type: "hardhead",
    id: 123,
    name: "Harðhaus #250",
    href: "/hardhead/123",
    date: "2027-01-15T20:00:00",
    dateString: "15. janúar 2027",
    location: "Bláskógar 3",
  },
  {
    type: "dinnerparty",
    id: 456,
    name: "Matar- og Rauðvínskvöld 2019",
    href: "/dinnerparties/456",
    date: "2019-11-02T00:00:00",
    dateString: "2. nóvember 2019",
  },
];

const event = {
  id: 7,
  name: "Þorrablót",
  date: "2027-01-23T18:00:00",
  connectedTo: {
    type: "hardhead",
    id: 99,
    name: "Harðhaus #200",
    href: "/hardhead/99",
  },
};

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <AuthContext.Provider
          value={{ authTokens: { token: "jwt" }, setAuthTokens: vi.fn() }}
        >
          <Routes>
            <Route path="/events/new" element={<EventEdit />} />
            <Route path="/events/:id/edit" element={<EventEdit />} />
            <Route path="/events/:id" element={<SingleEvent />} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>
  );

const choose = (value: string) =>
  fireEvent.change(screen.getByLabelText("Tengist (valfrjálst)"), {
    target: { value },
  });

const waitForOptions = () => screen.findByRole("option", { name: /2019/ });

const save = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

describe("Connecting an event", () => {
  let connections: () => Promise<{ data: unknown }>;

  beforeEach(() => {
    vi.clearAllMocks();
    connections = () => Promise.resolve({ data: options });
    mockedAxios.get.mockImplementation((url: string) => {
      if (url.includes("/events/connections")) {
        return connections();
      }
      return Promise.resolve({ data: url.endsWith("/events/7") ? event : [] });
    });
    mockedAxios.post.mockResolvedValue({ data: event });
    mockedAxios.put.mockResolvedValue({ data: event });
  });

  it("fills in the form from the chosen night and saves the connection", async () => {
    renderAt("/events/new");
    await waitForOptions();
    expect(
      screen.getByRole("option", { name: "Harðhaus #250 · 15. janúar 2027" })
    ).toBeInTheDocument();
    // The errors of the fields that are filled in go away.
    save("Vista");
    expect(
      await screen.findByText("Dagsetning vantar eða er ekki gild.")
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Nafn"), {
      target: { value: "Harðhaus" },
    });

    choose("hardhead-123");

    expect(screen.getByLabelText("Dagsetning")).toHaveValue("15.01.2027");
    expect(screen.getByLabelText("Klukkan (valfrjálst)")).toHaveValue("20:00");
    expect(screen.getByLabelText("Staðsetning")).toHaveValue("Bláskógar 3");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    save("Vista");
    await waitFor(() =>
      expect(mockedAxios.post.mock.calls[0]?.[1]).toMatchObject({
        date: "2027-01-15T20:00:00",
        connectedTo: { type: "hardhead", id: 123 },
      })
    );
  });

  it("is filled in when it is opened from a night", async () => {
    renderAt("/events/new?connect=hardhead-123");

    expect(await screen.findByLabelText("Nafn")).toHaveValue("Harðhaus #250");
    expect(screen.getByLabelText("Tengist (valfrjálst)")).toHaveValue(
      "hardhead-123"
    );
    expect(screen.getByLabelText("Dagsetning")).toHaveValue("15.01.2027");
    expect(screen.getByLabelText("Klukkan (valfrjálst)")).toHaveValue("20:00");
    expect(screen.getByLabelText("Staðsetning")).toHaveValue("Bláskógar 3");

    // As when the night is chosen in the form.
    choose("");
    expect(screen.getByLabelText("Dagsetning")).toHaveValue("");
    expect(screen.getByLabelText("Staðsetning")).toHaveValue("");
  });

  it("still opens when the nights can't be fetched, and asks only once", async () => {
    let requests = 0;
    connections = () => {
      requests += 1;
      return Promise.reject(new Error("Network error"));
    };
    renderAt("/events/new?connect=hardhead-123");

    expect(
      await screen.findByText("Ekki tókst að sækja kvöld til að tengja við.")
    ).toBeInTheDocument();
    await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
    expect(screen.getByLabelText("Nafn")).toHaveValue("");
    expect(requests).toBe(1);
  });

  it("is empty when the night it is opened from can't be chosen", async () => {
    renderAt("/events/new?connect=hardhead-999");

    expect(await screen.findByLabelText("Nafn")).toHaveValue("");
    expect(screen.getByLabelText("Tengist (valfrjálst)")).toHaveValue("");
  });

  it("changes only the connection of an existing event", async () => {
    renderAt("/events/7/edit");
    await waitForOptions();
    // Not in the list, but still the one that is chosen.
    expect(screen.getByLabelText("Tengist (valfrjálst)")).toHaveValue(
      "hardhead-99"
    );
    expect(mockedAxios.get).toHaveBeenCalledWith(
      "http://localhost:7072/api/events/connections?eventId=7",
      expect.anything()
    );

    choose("dinnerparty-456");
    save("Vista breytingar");

    await waitFor(() =>
      expect(mockedAxios.put.mock.calls[0]?.[1]).toMatchObject({
        date: "2027-01-23T18:00:00",
        location: "",
        connectedTo: { type: "dinnerparty", id: 456 },
      })
    );
  });

  it("removes the connection", async () => {
    renderAt("/events/7/edit");
    await waitForOptions();

    choose("");
    save("Vista breytingar");

    await waitFor(() =>
      expect(mockedAxios.put.mock.calls[0]?.[1]).toMatchObject({
        connectedTo: null,
      })
    );
  });

  it("keeps the connection when the list can't be fetched", async () => {
    connections = () => Promise.reject(new Error("Network error"));
    renderAt("/events/7/edit");
    expect(
      await screen.findByText("Ekki tókst að sækja kvöld til að tengja við.")
    ).toBeInTheDocument();

    save("Vista breytingar");

    await waitFor(() =>
      expect(mockedAxios.put.mock.calls[0]?.[1]).toMatchObject({
        connectedTo: { type: "hardhead", id: 99 },
      })
    );
  });

  it("can go back to a connection that isn't in the list", async () => {
    renderAt("/events/7/edit");
    await waitForOptions();

    choose("dinnerparty-456");
    choose("hardhead-99");
    save("Vista breytingar");

    await waitFor(() =>
      expect(mockedAxios.put.mock.calls[0]?.[1]).toMatchObject({
        connectedTo: { type: "hardhead", id: 99 },
      })
    );
  });

  it("links from the event to what it is connected to", async () => {
    renderAt("/events/7");

    expect(
      await screen.findByRole("link", { name: "Harðhaus #200" })
    ).toHaveAttribute("href", "/hardhead/99");
  });
});
