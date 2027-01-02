import type { Mock, Mocked } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import axios from "axios";
import config from "react-global-configuration";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../context/auth";
import Gang from ".";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: { get: vi.fn() },
}));

const mockedAxios = axios as Mocked<typeof axios>;
const mockedConfig = config as unknown as { get: Mock };

const user = (id: number, username: string, name = `Nafn ${id}`) => ({
  id,
  username,
  name,
  href: `/api/users/${id}`,
});

const FAIL = new Error("fail");
let answers: Record<string, unknown>;

const setGroups = (gangGroups: string[]) =>
  mockedConfig.get.mockImplementation((key: string) =>
    key === "gangGroups" ? gangGroups : ""
  );

beforeEach(() => {
  vi.clearAllMocks();
  setGroups(["US_L_HRESS", "US_L_FRND"]);
  answers = {
    birthdays: [{ user: user(9, "Ingvar"), date: "1978-12-28" }],
    US_L_HRESS: [user(2630, "Kromby"), user(2, "Addi")],
    US_L_FRND: [user(3, "Vinur")],
    US_L_HEAD: [user(4, "Haus")],
  };
  mockedAxios.get.mockImplementation((url: string) => {
    const key = url.includes("/birthdays")
      ? "birthdays"
      : url.split("role=")[1];
    return answers[key] === FAIL
      ? Promise.reject(FAIL)
      : Promise.resolve({ data: answers[key] });
  });
});

const renderPage = async () => {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <AuthContext.Provider
        value={{ authTokens: { token: "jwt" }, setAuthTokens: vi.fn() }}
      >
        <MemoryRouter>
          <Gang />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
  await waitFor(() =>
    expect(screen.queryByText("Sæki gögn...")).not.toBeInTheDocument()
  );
};

const titles = () =>
  screen.getAllByRole("heading").map((heading) => heading.textContent);

const post = (title: string) =>
  within(
    screen
      .getByRole("heading", { name: title })
      .closest("article") as HTMLElement
  );

it("shows the birthdays first and then one post per group", async () => {
  await renderPage();

  expect(titles()).toEqual(["Næstu afmæli", "Hressir", "Vinir"]);
  expect(document.title).toBe("Gengið | Hress.Org");
});

it("shows only the groups in the settings", async () => {
  setGroups(["US_L_HEAD"]);
  await renderPage();

  expect(titles()).toEqual(["Næstu afmæli", "Harðhausar"]);
  const urls = mockedAxios.get.mock.calls.map(([url]) => url);
  expect(urls).toHaveLength(2);
  urls.forEach((url) => {
    expect(url).toContain("role=US_L_HEAD");
    expect(url).not.toContain("US_L_HRESS");
  });
});

it.each([
  [1, "1 maður"],
  [2, "2 manns"],
  [11, "11 manns"],
  [21, "21 maður"],
])("counts %i in a group as %s", async (count, expected) => {
  answers.US_L_HRESS = Array.from({ length: count }, (_, i) =>
    user(i + 100, `u${i}`)
  );
  await renderPage();

  expect(post("Hressir").getByText(expected)).toBeInTheDocument();
});

it("sorts people by username in Icelandic order", async () => {
  // Chrome has no Icelandic order and uses the browser's own language instead.
  const english = new Intl.Collator("en");
  const localeCompare = vi
    .spyOn(String.prototype, "localeCompare")
    .mockImplementation(function (this: string, other: string) {
      return english.compare(this, other);
    });
  answers.US_L_HRESS = [
    "Örn",
    "Zak",
    "arni",
    "Þór",
    "Ási",
    "Ægir",
    "Bjarki",
  ].map((name, i) => user(i + 1, name));
  await renderPage();

  expect(
    post("Hressir")
      .getAllByRole("img")
      .map((img) => img.getAttribute("alt"))
  ).toEqual(["arni", "Ási", "Bjarki", "Zak", "Þór", "Ægir", "Örn"]);
  localeCompare.mockRestore();
});

it("links each photo to the member's page", async () => {
  await renderPage();

  expect(post("Hressir").getByRole("link", { name: /Kromby/ })).toHaveAttribute(
    "href",
    "/gang/2630"
  );
});

it("doesn't repeat the username for someone without a name", async () => {
  answers.US_L_FRND = [user(3, "Vinur", "Vinur")];
  await renderPage();

  expect(post("Vinir").getAllByText("Vinur")).toHaveLength(1);
});

it("shows the date of birth", async () => {
  await renderPage();

  expect(
    post("Næstu afmæli").getByRole("link", { name: /Ingvar/ })
  ).toHaveTextContent("28. desember 1978");
});

it("hides the birthdays when there are none", async () => {
  answers.birthdays = [];
  await renderPage();

  expect(titles()).toEqual(["Hressir", "Vinir"]);
});

it("says so when the birthdays can't be fetched", async () => {
  answers.birthdays = FAIL;
  await renderPage();

  expect(
    post("Næstu afmæli").getByText("Ekki tókst að sækja afmælin.")
  ).toBeInTheDocument();
  expect(post("Hressir").getByAltText("Kromby")).toBeInTheDocument();
});

it("still shows the other groups when one fails", async () => {
  answers.US_L_FRND = FAIL;
  await renderPage();

  expect(
    post("Vinir").getByText("Ekki tókst að sækja hópinn.")
  ).toBeInTheDocument();
  expect(post("Hressir").getByAltText("Kromby")).toBeInTheDocument();
});
