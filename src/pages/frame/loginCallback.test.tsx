import { StrictMode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthContext } from "../../context/auth";
import { completeLogin, createLoginUrl } from "../../utils/authService";
import { redirect } from "../../utils/redirect";
import LoginPage from "./login";
import LoginCallback from "./loginCallback";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({ get: () => "" }));
jest.mock("../../utils/authService");
jest.mock("../../utils/redirect");

const get = axios.get as jest.Mock;
const complete = completeLogin as jest.Mock;
const setAuthTokens = jest.fn();

const renderAt = (path: string, state?: object, authTokens?: object) => {
  const [pathname, search] = path.split("?");
  return render(
    <StrictMode>
      <AuthContext.Provider value={{ authTokens, setAuthTokens } as never}>
        <MemoryRouter
          initialEntries={[{ pathname, search: search && `?${search}`, state }]}
        >
          <Routes>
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

describe("new login", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    get.mockResolvedValue({ data: { balance: 0 } });
    complete.mockResolvedValue({ token: "jwt", returnPath: "/album" });
    (createLoginUrl as jest.Mock).mockResolvedValue("https://auth.test/start");
  });
  afterEach(() => jest.restoreAllMocks());

  it("keeps the old form on /login", () => {
    renderAt("/login");
    expect(screen.getByPlaceholderText("Lykilorð")).toBeInTheDocument();
    expect(createLoginUrl).not.toHaveBeenCalled();
  });

  it("goes to the auth service from /login?new=1, once", async () => {
    renderAt("/login?new=1", { from: "/album" });
    await waitFor(() =>
      expect(redirect).toHaveBeenCalledWith("https://auth.test/start")
    );
    expect(createLoginUrl).toHaveBeenCalledTimes(1);
    expect(createLoginUrl).toHaveBeenCalledWith("/album");
  });

  it("does not start a login when already logged in", async () => {
    renderAt("/login?new=1", undefined, { token: "jwt" });
    expect(await screen.findByText("Front page")).toBeInTheDocument();
    expect(createLoginUrl).not.toHaveBeenCalled();
  });

  it("stores the token and returns to the page the user came from", async () => {
    renderAt("/login/callback?code=a&state=b");
    expect(await screen.findByText("Albums")).toBeInTheDocument();
    expect(complete).toHaveBeenCalledTimes(1);
    expect(complete).toHaveBeenCalledWith("?code=a&state=b");
    expect(setAuthTokens).toHaveBeenCalledWith({
      token: "jwt",
      viaAuthService: true,
    });
  });

  it("shows the profile to users who owe money", async () => {
    get.mockResolvedValue({ data: { balance: 500 } });
    renderAt("/login/callback?code=a&state=b");
    expect(await screen.findByText("Profile")).toBeInTheDocument();
  });

  it("logs in even if the balance can't be read", async () => {
    get.mockRejectedValue(new Error("boom"));
    renderAt("/login/callback?code=a&state=b");
    expect(await screen.findByText("Albums")).toBeInTheDocument();
  });

  it("shows a message and a retry link when login is refused", async () => {
    complete.mockRejectedValue(new Error("boom"));
    renderAt("/login/callback?error=access_denied");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Innskráning tókst ekki."
    );
    expect(screen.getByText("Reyna aftur")).toHaveAttribute(
      "href",
      "/login?new=1"
    );
    expect(setAuthTokens).not.toHaveBeenCalled();
  });
});
