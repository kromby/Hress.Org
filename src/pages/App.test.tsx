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

// Has no types.
const jwt = require("jsonwebtoken");

jest.mock("axios");
jest.mock("../utils/redirect");
jest.mock("../utils/authService", () => ({
  ...jest.requireActual("../utils/authService"),
  createLoginUrl: jest.fn(),
}));
jest.mock("react-ga4", () => ({
  __esModule: true,
  default: { initialize: jest.fn(), send: jest.fn() },
}));
// Written as a module, which Jest doesn't read.
jest.mock("query-string", () => ({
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
  localStorage.setItem(
    "tokens",
    JSON.stringify({ token: jwt.sign({ sub: "1" }, "key", { expiresIn }) })
  );

beforeAll(() => {
  config.set({ apiPath: "https://api.test", authPath: "https://auth.test" });
});

beforeEach(() => {
  localStorage.clear();
  jest.clearAllMocks();
  (createLoginUrl as jest.Mock).mockResolvedValue("https://auth.test/start");
  (axios.get as jest.Mock).mockResolvedValue({ data: [] });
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
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  openPage("/login/callback?error=access_denied");

  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(createLoginUrl).not.toHaveBeenCalled();
});

test("the page the old site sends its users to logs them in", async () => {
  const token = jwt.sign({ sub: "1" }, "key", { expiresIn: 3600 });
  (axios.post as jest.Mock).mockResolvedValue({ data: token });
  openPage("/login/magic?code=abc&path=/chat/AskIngvar");

  expect(await screen.findByTitle("/chat/AskIngvar")).toBeInTheDocument();
  expect(screen.getByText("Menu")).toBeInTheDocument();
});

test("a login that ends while the menu is open doesn't leave the login page dimmed", async () => {
  logIn();
  const { token } = JSON.parse(localStorage.getItem("tokens") as string);
  openPage("/gang");
  fireEvent.click(screen.getByText("Menu"));
  expect(document.querySelector(".is-menu-visible")).not.toBeNull();

  // The mock shares "use" between requests and responses; only the latter handle errors.
  const onError = (axios.interceptors.response.use as jest.Mock).mock.calls
    .map(([, handler]) => handler)
    .find(Boolean);
  await act(async () => {
    await onError({
      config: { headers: { "X-Custom-Authorization": `token ${token}` } },
      response: { status: 401, data: { error: "login_required" } },
    }).catch(() => undefined);
  });

  await waitFor(() => expect(createLoginUrl).toHaveBeenCalledWith("/gang"));
  expect(document.querySelector(".is-menu-visible")).toBeNull();
});
