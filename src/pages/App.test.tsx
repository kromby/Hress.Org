import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import axios from "axios";
import config from "react-global-configuration";
import App from "./App";

jest.mock("axios");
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

beforeAll(() => {
  config.set(
    { apiPath: "https://api.test", authPath: "https://auth.test" },
    { freeze: false }
  );
});

beforeEach(() => {
  localStorage.clear();
  (axios.get as jest.Mock).mockResolvedValue({ data: [] });
});

test.each(["/chat/AskIngvar", "/chat/AskIngvar/Manage"])(
  "%s opens the page on the old site",
  async (path) => {
    openPage(path);

    expect(await screen.findByTitle(path)).toHaveAttribute(
      "src",
      `https://hress.azurewebsites.net/${path}`
    );
  }
);
