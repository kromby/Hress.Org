import { useEffect } from "react";
import { act, render, waitFor } from "@testing-library/react";
import axios, { InternalAxiosRequestConfig } from "axios";
import { useApiToken } from "./useApiToken";

vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "https://api.test",
},
}));

const answer = (request: InternalAxiosRequestConfig) =>
  Promise.resolve({
    data: null,
    status: 200,
    statusText: "OK",
    headers: {},
    config: request,
  });
const adapter = vi.fn(answer);

const sentHeader = async (url: string, headers?: Record<string, string>) => {
  const { config } = await axios.get(url, { adapter, headers });
  return config.headers.get("X-Custom-Authorization") ?? undefined;
};

const Page = () => {
  useEffect(() => {
    axios.get("https://api.test/api/first", { adapter });
  }, []);
  return null;
};

const Site = ({ token }: { token?: string }) => {
  useApiToken(token);
  return <Page />;
};

describe("useApiToken", () => {
  // Mocks are reset before each test.
  beforeEach(() => adapter.mockImplementation(answer));

  it("sends the token to our API", async () => {
    render(<Site token="mine" />);
    expect(await sentHeader("https://api.test/api/news")).toBe("token mine");
  });

  it("sends the token with the first requests of a page", async () => {
    render(<Site token="mine" />);
    await waitFor(() => expect(adapter).toHaveBeenCalled());
    expect(adapter.mock.calls[0][0].headers.get("X-Custom-Authorization")).toBe(
      "token mine"
    );
  });

  it.each([
    "https://www.omdbapi.com/?i=tt1",
    "https://auth.test/api/token",
    "https://api.test.example.com/api/news",
    "https://api.test@example.com/api/news",
    "http://api.test/api/news",
    "/api/news",
  ])("does not send the token to %s", async (url) => {
    render(<Site token="mine" />);
    expect(await sentHeader(url)).toBeUndefined();
  });

  it("keeps a token that the caller has set", async () => {
    render(<Site token="mine" />);
    expect(
      await sentHeader("https://api.test/api/news", {
        "X-Custom-Authorization": "token new",
      })
    ).toBe("token new");
  });

  it("follows logins and log-outs", async () => {
    const { rerender, unmount } = render(<Site />);
    const url = "https://api.test/api/news";
    expect(await sentHeader(url)).toBeUndefined();
    act(() => rerender(<Site token="new" />));
    expect(await sentHeader(url)).toBe("token new");
    act(() => rerender(<Site />));
    expect(await sentHeader(url)).toBeUndefined();
    act(() => rerender(<Site token="new" />));
    unmount();
    expect(await sentHeader(url)).toBeUndefined();
  });
});
