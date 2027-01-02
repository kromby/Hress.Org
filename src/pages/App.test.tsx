import type { Mock } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import axios from "axios";
import config from "react-global-configuration";
import { createLoginUrl } from "../utils/authService";
import App from "./App";

const makeToken = (expiresIn = 3600) => {
  const encode = (obj: object) =>
    btoa(JSON.stringify(obj))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
  const exp = Math.floor(Date.now() / 1000) + expiresIn;
  return `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: "1", exp })}.sig`;
};

vi.mock("axios");
vi.mock("../utils/redirect");
vi.mock("../utils/authService", async () => ({
  ...(await vi.importActual("../utils/authService")),
  createLoginUrl: vi.fn(),
}));
vi.mock("react-ga4", () => ({
  __esModule: true,
  default: { initialize: vi.fn(), send: vi.fn() },
}));
// Written as a module, which Jest doesn't read.
vi.mock("query-string", () => ({
  __esModule: true,
  default: {
    parse: (search: string) => Object.fromEntries(new URLSearchParams(search)),
  },
}));

const openPage = (path: string) => {
  window.history.pushState({}, "", path);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <App />
    </QueryClientProvider>
  );
};

const logIn = (expiresIn = 3600) =>
  localStorage.setItem("tokens", JSON.stringify({ token: makeToken(expiresIn) }));

beforeAll(() => {
  config.set({ apiPath: "https://api.test", authPath: "https://auth.test" });
});

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  (createLoginUrl as Mock).mockResolvedValue("https://auth.test/start");
  (axios.get as Mock).mockResolvedValue({ data: [] });
});

test.each(["/chat/AskIngvar", "/chat/AskIngvar/Manage"])(
  "%s opens the page on the old site",
  async (path) => {
    logIn();
    openPage(path);

    expect(await screen.findByTitle(path)).toHaveAttribute(
      "src",
      `https://hress.azurewebsites.net/${path}`
    );
  }
);

test.each([
  "/",
  "/news/12",
  "/hardhead?parentID=7#top",
  "/album/1",
  "/dinnerparties",
  "/gang?legacy=true",
  "/no-such-page",
])("%s asks for login, and shows nothing of the site", async (path) => {
  openPage(path);

  await waitFor(() => expect(createLoginUrl).toHaveBeenCalledWith(path));
  expect(createLoginUrl).toHaveBeenCalledTimes(1);
  expect(axios.get).not.toHaveBeenCalled();
  expect(screen.queryByText("Menu")).not.toBeInTheDocument();
  expect(document.querySelector("iframe, #sidebar, #menu")).toBeNull();
});

test("an expired login asks for a new one", async () => {
  logIn(-60);
  openPage("/news/12");

  await waitFor(() => expect(createLoginUrl).toHaveBeenCalledWith("/news/12"));
  expect(axios.get).not.toHaveBeenCalled();
});

test("the page the auth service returns to is open", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  openPage("/login/callback?error=access_denied");

  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(createLoginUrl).not.toHaveBeenCalled();
});

test("the page the old site sends its users to logs them in", async () => {
  const token = makeToken(3600);
  (axios.post as Mock).mockResolvedValue({ data: token });
  openPage("/login/magic?code=abc&path=/chat/AskIngvar");

  expect(await screen.findByTitle("/chat/AskIngvar")).toBeInTheDocument();
  expect(screen.getByText("Menu")).toBeInTheDocument();
});

test("a login that ends while the menu is open doesn't leave the login page dimmed", async () => {
  logIn();
  const { token } = JSON.parse(localStorage.getItem("tokens") as string);
  openPage("/yearly");
  fireEvent.click(screen.getByText("Menu"));
  expect(document.querySelector(".is-menu-visible")).not.toBeNull();

  // The mock shares "use" between requests and responses; only the latter handle errors.
  const onError = (axios.interceptors.response.use as Mock).mock.calls
    .map(([, handler]) => handler)
    .find(Boolean);
  await act(async () => {
    await onError({
      config: { headers: { "X-Custom-Authorization": `token ${token}` } },
      response: { status: 401, data: { error: "login_required" } },
    }).catch(() => undefined);
  });

  await waitFor(() => expect(createLoginUrl).toHaveBeenCalledWith("/yearly"));
  expect(document.querySelector(".is-menu-visible")).toBeNull();
});
