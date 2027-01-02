import type { Mocked } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../../context/auth";
import NightEvent from "./nightEvent";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedAxios = axios as Mocked<typeof axios>;

const daysFromNow = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(0, 0, 0, 0);
  return date;
};

let client: QueryClient;

const renderNight = (date: Date | null, hasUnsavedChanges = false) =>
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AuthContext.Provider
          value={{ authTokens: { token: "jwt" }, setAuthTokens: vi.fn() }}
        >
          <NightEvent
            id={123}
            date={date}
            hasUnsavedChanges={hasUnsavedChanges}
          />
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>
  );

describe("NightEvent", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    client = new QueryClient();
    // What axios returns when the night has no event.
    mockedAxios.get.mockResolvedValue({ data: "" });
  });

  it.each([0, 5])(
    "links to creating an event for a night in %i days",
    async (days) => {
      renderNight(daysFromNow(days));

      expect(
        await screen.findByRole("link", { name: "Skrá viðburð" })
      ).toHaveAttribute("href", "/events/new?connect=hardhead-123");
    }
  );

  it.each([
    ["there are unsaved changes", daysFromNow(5), true],
    ["the date isn't valid", null, false],
  ])("asks for the night to be saved when %s", async (_, date, unsaved) => {
    renderNight(date, unsaved);

    expect(await screen.findByText(/Vistaðu kvöldið/)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("offers nothing for a night that is over", async () => {
    const { container } = renderNight(daysFromNow(-1));

    // Nothing is shown while loading either, so wait until it is done.
    await waitFor(() =>
      expect(client.getQueryCache().getAll()[0]?.state.status).toBe("success")
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("links to the event that the night has, also when it is over", async () => {
    mockedAxios.get.mockResolvedValue({ data: { id: 7, name: "Harðhaus" } });
    renderNight(daysFromNow(-1));

    expect(
      await screen.findByRole("link", { name: "Harðhaus" })
    ).toHaveAttribute("href", "/events/7");
    expect(screen.queryByText("Skrá viðburð")).not.toBeInTheDocument();
  });

  it("doesn't offer to create an event when it isn't known if there is one", async () => {
    mockedAxios.get.mockRejectedValue(new Error("Network error"));
    renderNight(daysFromNow(5));

    expect(await screen.findByText(/Ekki tókst að sækja/)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
