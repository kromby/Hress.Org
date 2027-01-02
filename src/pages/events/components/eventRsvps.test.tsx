import type { Mocked } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../../context/auth";
import { EventRsvp, RsvpAnswer } from "../../../types/event";
import EventRsvps from "./eventRsvps";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedAxios = axios as Mocked<typeof axios>;
const ME = 2630;
const headers = { headers: { "X-Custom-Authorization": "token jwt" } };

const rsvp = (id: number, username: string, answer: RsvpAnswer): EventRsvp => ({
  user: { id, username, href: `/api/users/${id}` } as EventRsvp["user"],
  answer,
});

const httpError = (status: number, data?: string) =>
  Object.assign(new Error(`Status ${status}`), { response: { status, data } });

const renderRsvps = (now = "2027-01-10T12:00:00Z") => {
  const setAuthTokens = vi.fn();
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AuthContext.Provider
          value={{ authTokens: { token: "jwt" }, setAuthTokens }}
        >
          <EventRsvps
            event={{ id: 7, name: "Þorrablót", date: "2027-01-23T18:00:00" }}
            now={new Date(now)}
          />
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>
  );
  return { setAuthTokens, queryClient };
};

const pressed = () =>
  screen
    .getAllByRole("button")
    .filter((button) => button.getAttribute("aria-pressed") === "true")
    .map((button) => button.textContent);

describe("EventRsvps", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.setItem("userID", String(ME));
  });

  afterEach(() => localStorage.removeItem("userID"));

  it("shows who has answered what, and marks the user's own answer", async () => {
    mockedAxios.get.mockResolvedValue({
      data: [
        rsvp(1, "Anna", "yes"),
        rsvp(ME, "Kromby", "maybe"),
        rsvp(3, "Jónsi", "no"),
        rsvp(4, "Bjarni", "no"),
      ],
    });
    renderRsvps();

    expect(
      await screen.findByRole("heading", { name: "Mæta (1)" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Mæta kannski (1)" })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Komast ekki (2)" })
    ).toBeInTheDocument();
    expect(screen.getByText("Jónsi, Bjarni")).toBeInTheDocument();
    expect(pressed()).toEqual(["Kannski"]);
    expect(mockedAxios.get).toHaveBeenCalledWith(
      "http://localhost:7072/api/events/7/rsvps",
      headers
    );
  });

  it("saves an answer and updates the buttons and the list", async () => {
    mockedAxios.get.mockResolvedValue({ data: [] });
    mockedAxios.put.mockResolvedValue({ data: [rsvp(ME, "Kromby", "yes")] });
    renderRsvps();

    expect(
      await screen.findByText("Enginn hefur svarað ennþá.")
    ).toBeInTheDocument();
    expect(pressed()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Mæti" }));

    expect(
      await screen.findByRole("heading", { name: "Mæta (1)" })
    ).toBeInTheDocument();
    expect(pressed()).toEqual(["Mæti"]);
    expect(mockedAxios.put).toHaveBeenCalledWith(
      "http://localhost:7072/api/events/7/rsvp",
      { answer: "yes" },
      headers
    );
  });

  it("keeps the earlier answer and shows an error when saving fails", async () => {
    mockedAxios.get.mockResolvedValue({ data: [rsvp(ME, "Kromby", "yes")] });
    mockedAxios.put.mockRejectedValue(
      httpError(400, "Viðburðurinn er liðinn.")
    );
    renderRsvps();

    fireEvent.click(await screen.findByRole("button", { name: "Kemst ekki" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Ekki tókst að vista svarið: Viðburðurinn er liðinn."
    );
    expect(pressed()).toEqual(["Mæti"]);
  });

  it("can still be answered on the day", async () => {
    mockedAxios.get.mockResolvedValue({ data: [rsvp(1, "Anna", "yes")] });
    renderRsvps("2027-01-23T23:59:00Z");
    expect(
      await screen.findByRole("button", { name: "Mæti" })
    ).toBeInTheDocument();
  });

  it("shows only the answers once the event is over", async () => {
    mockedAxios.get.mockResolvedValue({ data: [rsvp(1, "Anna", "yes")] });
    renderRsvps("2027-01-24T00:00:00Z");
    expect(
      await screen.findByRole("heading", { name: "Mæta (1)" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows an error without buttons when the answers can't be fetched", async () => {
    mockedAxios.get.mockRejectedValue(httpError(500));
    renderRsvps();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Ekki tókst að sækja svörin."
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("drops a token rejected while saving", async () => {
    mockedAxios.get.mockResolvedValue({ data: [] });
    mockedAxios.put.mockRejectedValue(httpError(401));
    const { setAuthTokens } = renderRsvps();
    fireEvent.click(await screen.findByRole("button", { name: "Mæti" }));
    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });

  it("drops a token rejected while saving, also after a failed refetch", async () => {
    mockedAxios.get.mockResolvedValueOnce({ data: [] });
    mockedAxios.get.mockRejectedValue(httpError(500));
    mockedAxios.put.mockRejectedValue(httpError(401));
    const { setAuthTokens, queryClient } = renderRsvps();
    await screen.findByRole("button", { name: "Mæti" });
    await act(() => queryClient.refetchQueries());
    expect(setAuthTokens).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Mæti" }));
    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });

  it("drops a token rejected while fetching the answers", async () => {
    mockedAxios.get.mockRejectedValue(httpError(401));
    const { setAuthTokens } = renderRsvps();
    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });

  it("changes an earlier answer", async () => {
    mockedAxios.get.mockResolvedValue({ data: [rsvp(ME, "Kromby", "yes")] });
    mockedAxios.put.mockResolvedValue({ data: [rsvp(ME, "Kromby", "no")] });
    renderRsvps();
    fireEvent.click(await screen.findByRole("button", { name: "Kemst ekki" }));
    expect(
      await screen.findByRole("heading", { name: "Komast ekki (1)" })
    ).toBeInTheDocument();
    expect(pressed()).toEqual(["Kemst ekki"]);
  });
});
