import type { Mock } from "vitest";
import axios from "axios";
import {
  changePasswordUrl,
  completeLogin,
  createLoginUrl,
  logoutAllUrl,
  logoutUrl,
} from "./authService";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: (key: string) => (key === "authPath" ? "https://auth.test" : undefined),
},
}));

const post = axios.post as Mock;

const start = async (returnPath?: unknown) =>
  new URL(await createLoginUrl(returnPath));

describe("authService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    post.mockResolvedValue({ data: { access_token: "jwt" } });
  });

  it("starts a login with PKCE and a state that differs every time", async () => {
    const url = await start("/album");
    expect(url.origin + url.pathname).toBe("https://auth.test/api/authorize");
    const query = Object.fromEntries(url.searchParams);
    expect(query).toMatchObject({
      response_type: "code",
      client_id: "hress-org",
      redirect_uri: "http://localhost/login/callback",
      code_challenge_method: "S256",
    });
    expect(query.state).toMatch(/^[\w-]{43}$/);
    expect(query.code_challenge).toMatch(/^[\w-]{43}$/);
    expect((await start()).searchParams.get("state")).not.toBe(query.state);
  });

  it("exchanges the code with the matching verifier, once", async () => {
    const url = await start("/album");
    const search = `?code=abc&state=${url.searchParams.get("state")}`;

    await expect(completeLogin(search)).resolves.toEqual({
      token: "jwt",
      returnPath: "/album",
    });

    const [address, body] = post.mock.calls[0];
    expect(address).toBe("https://auth.test/api/token");
    expect(Object.fromEntries(body)).toMatchObject({
      grant_type: "authorization_code",
      code: "abc",
      client_id: "hress-org",
      redirect_uri: "http://localhost/login/callback",
    });
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(body.get("code_verifier"))
    );
    const challenge = url.searchParams.get("code_challenge") ?? "";
    expect(atob(challenge.replace(/-/g, "+").replace(/_/g, "/"))).toBe(
      String.fromCharCode(...Array.from(new Uint8Array(digest)))
    );

    await expect(completeLogin(search)).rejects.toThrow();
    expect(post).toHaveBeenCalledTimes(1);
  });

  it.each(["?code=abc&state=other", "?code=abc", ""])(
    "refuses a callback this tab did not start: '%s'",
    async (search) => {
      await start();
      await expect(completeLogin(search)).rejects.toThrow();
      expect(post).not.toHaveBeenCalled();
    }
  );

  it("refuses an error answer", async () => {
    const state = (await start()).searchParams.get("state");
    await expect(
      completeLogin(`?error=access_denied&state=${state}`)
    ).rejects.toThrow("access_denied");
    expect(post).not.toHaveBeenCalled();
  });

  it("refuses an answer without a token", async () => {
    post.mockResolvedValue({ data: {} });
    const state = (await start()).searchParams.get("state");
    await expect(completeLogin(`?code=a&state=${state}`)).rejects.toThrow();
  });

  it.each([
    undefined,
    "https://evil.test",
    "//evil.test",
    "/\\evil.test",
    "/login",
    "/login?new=1",
    "/login/callback",
  ])(
    "returns to the front page instead of '%s'",
    async (path) => {
      const state = (await start(path)).searchParams.get("state");
      const result = await completeLogin(`?code=a&state=${state}`);
      expect(result.returnPath).toBe("/");
    }
  );

  it("builds the log out and change password addresses", () => {
    expect(logoutUrl()).toBe(
      "https://auth.test/logout?client_id=hress-org&post_logout_redirect_uri=http%3A%2F%2Flocalhost%2F"
    );
    expect(logoutAllUrl()).toBe(
      "https://auth.test/logout-all?client_id=hress-org&return_uri=http%3A%2F%2Flocalhost%2Fprofile"
    );
    expect(changePasswordUrl()).toBe(
      "https://auth.test/password?client_id=hress-org&return_uri=http%3A%2F%2Flocalhost%2Fprofile"
    );
  });
});
