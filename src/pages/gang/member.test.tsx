import type { Mocked } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import axios from "axios";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../context/auth";
import { MemberProfile } from "../../types/member";
import Member from "./member";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: { get: () => "" },
}));

const mockedAxios = axios as Mocked<typeof axios>;
const setAuthTokens = vi.fn();

// Here to check that it never becomes a link.
// skipcq: JS-0087
const SCRIPT_URL = "javascript:alert(1)";

const sparse = {
  user: { id: 2630, username: "Kromby", href: "/api/users/2630" },
  fullName: "Kromby",
  contacts: [],
  photos: [],
} as unknown as MemberProfile;

const full: MemberProfile = {
  ...sparse,
  fullName: "Jón Jónsson",
  birthday: "1978-12-28",
  town: "Hafnarfjörður",
  motto: "Áfram gakk",
  aboutMe: "Bara ég",
  interests: "Bjór",
  isHardhead: true,
  contacts: [
    { type: "Netfang", value: "a@b.is" },
    { type: "Vefur", value: "https://x.is/@me" },
    { type: "Farsími", value: "555 1234" },
    { type: "Annað", value: SCRIPT_URL },
  ],
  photos: [
    { id: 6, href: "/api/images/6/content" },
    { id: 7, href: "/api/images/7/content" },
  ],
};

const renderAt = (path = "/gang/2630") =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthContext.Provider
        value={{ authTokens: { token: "jwt" }, setAuthTokens }}
      >
        <MemoryRouter initialEntries={[path]}>
          <Link to="/gang/2">next</Link>
          <Routes>
            <Route
              path="/gang/:id"
              element={<Member now={new Date(2026, 11, 26)} />}
            />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );

const renderMember = async (profile: MemberProfile) => {
  mockedAxios.get.mockResolvedValue({ data: profile });
  renderAt();
  await screen.findByRole("heading", { name: "Kromby" });
};

const post = (title: string) =>
  within(
    screen
      .getByRole("heading", { name: title })
      .closest("article") as HTMLElement
  );

beforeEach(() => vi.clearAllMocks());

it("shows everything about a member", async () => {
  await renderMember(full);

  const values = [
    ["Nafn", "Jón Jónsson"],
    ["Afmæli", "28. desember 1978 · 47 ára"],
    ["Borg/bær", "Hafnarfjörður"],
    ["Mottó", "Áfram gakk"],
    ["Um mig", "Bara ég"],
    ["Áhugamál", "Bjór"],
  ];
  values.forEach(([label, value]) =>
    expect(screen.getByText(label).nextElementSibling).toHaveTextContent(value)
  );
  expect(document.title).toBe("Kromby | Hress.Org");
});

it("leaves out everything a member hasn't filled in", async () => {
  await renderMember(sparse);

  expect(screen.getByAltText("Kromby")).toBeInTheDocument();
  expect(screen.getByText("Nafn").nextElementSibling).toHaveTextContent(
    "Kromby"
  );
  [
    "Afmæli",
    "Borg/bær",
    "Mottó",
    "Um mig",
    "Áhugamál",
    "Samskipti",
    "Myndir",
    "Harðhausasíðan",
  ].forEach((text) => expect(screen.queryByText(text)).not.toBeInTheDocument());
});

it("links email and web addresses, and nothing else", async () => {
  await renderMember(full);

  const contacts = post("Samskipti");
  expect(contacts.getAllByRole("link")).toHaveLength(2);
  expect(contacts.getByRole("link", { name: "a@b.is" })).toHaveAttribute(
    "href",
    "mailto:a@b.is"
  );
  const web = contacts.getByRole("link", { name: "https://x.is/@me" });
  expect(web).toHaveAttribute("href", "https://x.is/@me");
  expect(web).toHaveAttribute("target", "_blank");
  expect(web).toHaveAttribute("rel", "noopener noreferrer");
  expect(contacts.getByText("555 1234")).toBeInTheDocument();
  expect(contacts.getByText(SCRIPT_URL)).toBeInTheDocument();
});

it("links a Harðhaus to the Harðhaus page", async () => {
  await renderMember(full);

  expect(screen.getByRole("link", { name: "Harðhausasíðan" })).toHaveAttribute(
    "href",
    "/hardhead/users/2630"
  );
});

it("shows the other photos", async () => {
  await renderMember(full);

  expect(post("Myndir").getAllByRole("img")).toHaveLength(2);
});

it("says so when the member doesn't exist", async () => {
  mockedAxios.get.mockRejectedValue({ response: { status: 404 } });
  renderAt();

  expect(
    await screen.findByText("Þessi hresslingur fannst ekki.")
  ).toBeInTheDocument();
});

it("doesn't ask for a member with an invalid ID", () => {
  renderAt("/gang/abc");

  expect(
    screen.getByText("Þessi hresslingur fannst ekki.")
  ).toBeInTheDocument();
  expect(mockedAxios.get).not.toHaveBeenCalled();
});

it("says so when the request fails", async () => {
  mockedAxios.get.mockRejectedValue({ response: { status: 500 } });
  renderAt();

  expect(
    await screen.findByText("Ekki tókst að sækja síðuna.")
  ).toBeInTheDocument();
  expect(setAuthTokens).not.toHaveBeenCalled();
});

it("drops a rejected login", async () => {
  mockedAxios.get.mockRejectedValue({ response: { status: 401 } });
  renderAt();

  await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
});

it("doesn't show one member while loading another", async () => {
  await renderMember(full);
  mockedAxios.get.mockReturnValue(new Promise(() => undefined));

  fireEvent.click(screen.getByRole("link", { name: "next" }));

  expect(await screen.findByText("Sæki gögn...")).toBeInTheDocument();
  expect(screen.queryByText("Kromby")).not.toBeInTheDocument();
  expect(screen.queryByText("Jón Jónsson")).not.toBeInTheDocument();
  expect(document.title).not.toContain("Kromby");
});
