import type { Mocked } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Mission } from "../../types/mission";
import Missions from ".";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: { get: () => "" },
}));

const mockedAxios = axios as Mocked<typeof axios>;

const missions = [
  { id: 4868, number: 45, location: "Skeifan", dateString: "6. júní 2009" },
  {
    id: 4867,
    number: 44,
    location: "Akureyri",
    date: "2008-01-01T00:00:00",
    dateString: "1. janúar 2008",
    commentCount: 3,
    averageRating: 6,
  },
  {
    id: 4866,
    number: 43,
    location: "Þórshöfn",
    date: "2009-01-01T00:00:00",
    dateString: "1. janúar 2009",
    commentCount: 5,
    averageRating: 4,
  },
  {
    id: 4865,
    number: 42,
    date: "2010-01-01T00:00:00",
    dateString: "1. janúar 2010",
  },
] as Mission[];

const latest = {
  mission: { ...missions[0], description: "Stór og björt búð" },
  attendees: [],
  photos: [],
  comments: [],
};

const answer = (list?: unknown, visit?: unknown) =>
  mockedAxios.get.mockImplementation((url) => {
    const data = url === "/api/missions" ? list : visit;
    return data ? Promise.resolve({ data }) : Promise.reject(new Error());
  });

const renderList = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Missions />
      </MemoryRouter>
    </QueryClientProvider>
  );

const rowNumbers = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0].textContent);

const header = (name: string) => screen.getByRole("columnheader", { name });
const sortBy = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => vi.clearAllMocks());

it("shows the story, the latest visit and the others", async () => {
  answer(missions, latest);
  renderList();

  expect(await screen.findByText("Stór og björt búð")).toBeInTheDocument();
  expect(document.title).toBe("Mission ÁTVR | Hress.Org");
  expect(
    screen.getByText(/^15\. september síðastliðin hófu þrír ungir piltar/)
  ).toBeInTheDocument();
  expect(screen.getByText("Síðasta mission")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "45. Skeifan" })).toHaveAttribute(
    "href",
    "/mission/4868"
  );
  expect(mockedAxios.get).toHaveBeenCalledWith("/api/missions/4868");

  expect(
    screen.getByRole("heading", { name: "Önnur mission" })
  ).toBeInTheDocument();
  expect(rowNumbers()).toEqual(["44", "43", "42"]);
  const row = within(screen.getAllByRole("row")[1]);
  expect(row.getByRole("link", { name: "Akureyri" })).toHaveAttribute(
    "href",
    "/mission/4867"
  );
  expect(row.getByText("1. janúar 2008")).toBeInTheDocument();
  expect(row.getByText("3")).toBeInTheDocument();
  expect(
    row.getByRole("img", { name: "Einkunn: 6 af 10" })
  ).toBeInTheDocument();
});

it("handles a visit without a shop, comments or rating", async () => {
  answer(missions, latest);
  renderList();

  const link = await screen.findByRole("link", { name: "Óþekkt" });
  expect(link).toHaveAttribute("href", "/mission/4865");
  const row = within(link.closest("tr") as HTMLElement);
  expect(row.getByText("0")).toBeInTheDocument();
  expect(row.queryByRole("img")).not.toBeInTheDocument();
});

it("sorts by the clicked column, and reverses on the next click", async () => {
  answer(missions, latest);
  renderList();
  await screen.findByRole("table");

  expect(header("Nr.")).toHaveAttribute("aria-sort", "descending");

  sortBy("Vínbúð");
  expect(header("Vínbúð")).toHaveAttribute("aria-sort", "ascending");
  expect(header("Nr.")).not.toHaveAttribute("aria-sort");
  expect(rowNumbers()).toEqual(["42", "44", "43"]);
  sortBy("Vínbúð");
  expect(header("Vínbúð")).toHaveAttribute("aria-sort", "descending");
  expect(rowNumbers()).toEqual(["43", "44", "42"]);

  sortBy("Dagsetning");
  expect(header("Dagsetning")).toHaveAttribute("aria-sort", "descending");
  expect(rowNumbers()).toEqual(["42", "43", "44"]);
  sortBy("Athugasemdir");
  expect(header("Athugasemdir")).toHaveAttribute("aria-sort", "descending");
  expect(rowNumbers()).toEqual(["43", "44", "42"]);
  sortBy("Einkunn");
  expect(header("Einkunn")).toHaveAttribute("aria-sort", "descending");
  expect(rowNumbers()).toEqual(["44", "43", "42"]);
});

it("reverses the numbers on the first click", async () => {
  answer(missions, latest);
  renderList();
  await screen.findByRole("table");

  sortBy("Nr.");

  expect(header("Nr.")).toHaveAttribute("aria-sort", "ascending");
  expect(rowNumbers()).toEqual(["42", "43", "44"]);
});

it("shows the rest when the latest visit can't be loaded", async () => {
  answer(missions);
  renderList();

  expect(
    await screen.findByText("Ekki tókst að sækja síðasta mission.")
  ).toBeInTheDocument();
  expect(screen.getByText(/^15\. september/)).toBeInTheDocument();
  expect(rowNumbers()).toEqual(["44", "43", "42"]);
});

it("shows the story when the list can't be loaded", async () => {
  answer();
  renderList();

  expect(
    await screen.findByText("Ekki tókst að sækja listann.")
  ).toBeInTheDocument();
  expect(screen.getByText(/^15\. september/)).toBeInTheDocument();
  expect(screen.queryByText("Síðasta mission")).not.toBeInTheDocument();
});
