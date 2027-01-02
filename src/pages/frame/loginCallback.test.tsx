import type { Mock } from "vitest";
import { StrictMode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthContext } from "../../context/auth";
import {
  completeLogin,
  createLoginUrl,
  localPath,
} from "../../utils/authService";
import { redirectToLogin } from "../../utils/redirect";
import LoginPage from "./login";
import LoginCallback from "./loginCallback";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: { get: () => "" },
}));
vi.mock("../../utils/authService");
vi.mock("../../utils/redirect");

const get = axios.get as Mock;
const complete = completeLogin as Mock;
const setAuthTokens = vi.fn();

const renderAt = (path: string, state?: object, authTokens?: object) => {
  const [pathname, search] = path.split("?");
  return render(
    <StrictMode>
      <AuthContext.Provider value={{ authTokens, setAuthTokens } as never}>
        <MemoryRouter
          initialEntries={[{ pathname, search: search && `?${search}`, state }]}
        >
          <Link to="/other">Elsewhere</Link>
          <Routes>
            <Route path="/other" element={<p>Other page</p>} />
            <Route path="/" element={<p>Front page</p>} />
            <Route path="/album" element={<p>Albums</p>} />
            <Route path="/profile" element={<p>Profile</p>} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/login/callback" element={<LoginCallback />} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </StrictMode>
  );
};

describe("login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    get.mockResolvedValue({ data: { balance: 0 } });
    complete.mockResolvedValue({ token: "jwt", returnPath: "/album" });
    (localPath as Mock).mockReturnValue("/");
    (createLoginUrl as Mock).mockResolvedValue("https://auth.test/start");
  });
  afterEach(() => vi.restoreAllMocks());

  it("goes to the auth service from /login, once", async () => {
    renderAt("/login", { from: "/album" });
    await waitFor(() =>
      expect(redirectToLogin).toHaveBeenCalledWith("https://auth.test/start")
    );
    expect(createLoginUrl).toHaveBeenCalledTimes(1);
    expect(createLoginUrl).toHaveBeenCalledWith("/album");
  });

  it("shows a message when the login can't be started", async () => {
    (createLoginUrl as Mock).mockRejectedValue(new Error("boom"));
    renderAt("/login");
    expect(
      await screen.findByText(/Innskráning tókst ekki/)
    ).toBeInTheDocument();
    expect(redirectToLogin).not.toHaveBeenCalled();
  });

  it("does not start a login when already logged in", async () => {
    renderAt("/login", undefined, { token: "jwt" });
    expect(await screen.findByText("Front page")).toBeInTheDocument();
    expect(createLoginUrl).not.toHaveBeenCalled();
  });

  it("stores the token and returns to the page the user came from", async () => {
    renderAt("/login/callback?code=a&state=b");
    expect(await screen.findByText("Albums")).toBeInTheDocument();
    expect(complete).toHaveBeenCalledTimes(1);
    expect(complete).toHaveBeenCalledWith("?code=a&state=b");
    expect(setAuthTokens).toHaveBeenCalledWith({ token: "jwt" });
  });

  it("shows the profile to users who owe money", async () => {
    get.mockResolvedValue({ data: { balance: 500 } });
    renderAt("/login/callback?code=a&state=b");
    expect(await screen.findByText("Profile")).toBeInTheDocument();
  });

  it("logs in even if the balance can't be read", async () => {
    const error = Object.assign(new Error("boom"), {
      config: { headers: { "X-Custom-Authorization": "token jwt" } },
    });
    get.mockRejectedValue(error);
    renderAt("/login/callback?code=a&state=b");
    expect(await screen.findByText("Albums")).toBeInTheDocument();
    // The error object holds the token, so it must not be logged.
    expect(console.error).toHaveBeenCalledWith("[LoginCallback]", "boom");
    expect(console.error).not.toHaveBeenCalledWith(expect.anything(), error);
  });

  it("stops when the API refuses the new token", async () => {
    get.mockRejectedValue(
      Object.assign(new Error("boom"), { response: { status: 401 } })
    );
    renderAt("/login/callback?code=a&state=b");
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(setAuthTokens).not.toHaveBeenCalled();
  });

  it("logs in without moving a user who went to another page", async () => {
    let answer: (value: unknown) => void = () => undefined;
    get.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderAt("/login/callback?code=a&state=b");
    await waitFor(() => expect(get).toHaveBeenCalled());
    fireEvent.click(screen.getByText("Elsewhere"));
    await act(async () => {
      answer({ data: { balance: 0 } });
      await Promise.resolve();
    });
    expect(setAuthTokens).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Other page")).toBeInTheDocument();
  });

  it("shows a message and a retry link when login is refused", async () => {
    complete.mockRejectedValue(new Error("boom"));
    renderAt("/login/callback?error=access_denied");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Innskráning tókst ekki."
    );
    expect(screen.getByText("Reyna aftur")).toHaveAttribute("href", "/login");
    expect(setAuthTokens).not.toHaveBeenCalled();
  });
});
