import { useEffect, useState } from "react";
import { act, render, screen } from "@testing-library/react";
import axios, { AxiosError, AxiosHeaders } from "axios";
import { useLoginEnded } from "./useLoginEnded";

const ENDED = { error: "login_ended" };
const clearCaches = jest.fn();
let setTokens: (tokens: object | undefined) => void;

const request = (status: number, data: unknown, token?: string) =>
  axios
    .get("/api/menus", {
      headers: new AxiosHeaders(
        token ? { "X-Custom-Authorization": `token ${token}` } : {}
      ),
      adapter: (config) =>
        Promise.reject(
          new AxiosError("failed", undefined, config, null, {
            status,
            data,
            statusText: "",
            headers: {},
            config,
          })
        ),
    })
    .catch((e) => e.response.status);

const Page = () => {
  useEffect(() => {
    request(401, ENDED, "at-start");
  }, []);
  return null;
};

const Site = ({ token = "mine" }) => {
  const [tokens, setAuthTokens] = useState<{ token?: string } | undefined>({
    token,
  });
  setTokens = setAuthTokens;
  useLoginEnded(setAuthTokens, clearCaches);
  return (
    <>
      <Page />
      <p>Token: {tokens?.token ?? "none"}</p>
    </>
  );
};

const store = (token: string) =>
  localStorage.setItem("tokens", JSON.stringify({ token }));
const refuse = (status = 401, data: unknown = ENDED, token = "mine") =>
  act(async () => {
    expect(await request(status, data, token)).toBe(status);
  });

describe("useLoginEnded", () => {
  beforeEach(() => {
    localStorage.clear();
    clearCaches.mockClear();
  });

  it("drops the token here and in storage", async () => {
    store("mine");
    render(<Site />);
    await refuse();
    screen.getByText("Token: none");
    expect(localStorage.getItem("tokens")).toBeNull();
    expect(clearCaches).toHaveBeenCalled();
  });

  it("drops a token that is no longer valid", async () => {
    store("mine");
    render(<Site />);
    await refuse(401, { error: "login_required" });
    screen.getByText("Token: none");
    expect(localStorage.getItem("tokens")).toBeNull();
  });

  it("drops the token when another tab has already removed it from storage", async () => {
    render(<Site />);
    await refuse();
    screen.getByText("Token: none");
  });

  it("keeps a new login that another tab has stored", async () => {
    store("new");
    render(<Site />);
    await refuse();
    screen.getByText("Token: none");
    expect(localStorage.getItem("tokens")).toBe('{"token":"new"}');
  });

  it("keeps a new login when the answer about the old one comes late", async () => {
    render(<Site />);
    act(() => setTokens({ token: "new" }));
    store("new");
    await refuse();
    screen.getByText("Token: new");
    expect(localStorage.getItem("tokens")).toBe('{"token":"new"}');
  });

  it("sees the answers to the first requests of a page", async () => {
    render(<Site token="at-start" />);
    await screen.findByText("Token: none");
  });

  it("leaves other errors to the page", async () => {
    store("mine");
    render(<Site />);
    await refuse(401, "");
    await refuse(401, { error: "other" });
    await refuse(500, ENDED);
    await refuse(401, ENDED, "");
    screen.getByText("Token: mine");
    expect(localStorage.getItem("tokens")).toBe('{"token":"mine"}');
  });
});
