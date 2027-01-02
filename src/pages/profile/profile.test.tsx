import type { Mock } from "vitest";
import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthContext } from "../../context/auth";
import { disablePush } from "../notifications/push";
import { redirect } from "../../utils/redirect";
import Profile from ".";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: (key: string) => (key === "authPath" ? "https://auth.test" : ""),
},
}));
vi.mock("../notifications/push", () => ({ disablePush: vi.fn() }));
vi.mock("../../utils/redirect");

const TOKENS = { token: "jwt" };
let dropToken: () => void = () => undefined;

const Site = () => {
  const [isLoggedIn, setIsLoggedIn] = useState(true);
  const authTokens = isLoggedIn ? TOKENS : undefined;
  const setAuthTokens = (tokens?: object) => setIsLoggedIn(Boolean(tokens));
  dropToken = () => setIsLoggedIn(false);
  return (
    <AuthContext.Provider value={{ authTokens, setAuthTokens } as never}>
      <MemoryRouter initialEntries={["/profile"]}>
        <Routes>
          <Route path="/profile" element={<Profile />} />
          <Route path="/login" element={<p>Login page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
};

describe("Profile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (axios.get as Mock).mockResolvedValue({
      data: { transactions: [], balance: 0 },
    });
    (disablePush as Mock).mockResolvedValue(null);
  });

  it("turns push off, drops the token and leaves to log out everywhere", async () => {
    render(<Site />);
    fireEvent.click(await screen.findByText("Útskrá alls staðar"));

    await screen.findByText("Login page");
    expect(disablePush).toHaveBeenCalledWith("jwt");
    expect(redirect).toHaveBeenCalledWith(
      expect.stringMatching(/^https:\/\/auth\.test\/logout-all\?/)
    );
  });

  it("drops the token when leaving to change the password, but keeps push on", async () => {
    render(<Site />);
    const link = await screen.findByText("Breyta lykilorði");
    expect(link.closest("a")?.href).toMatch(/^https:\/\/auth\.test\/password/);
    fireEvent.click(link);

    await screen.findByText("Login page");
    expect(disablePush).not.toHaveBeenCalled();
  });

  it("asks for a new login when the login has been ended", async () => {
    render(<Site />);
    await screen.findByText("Breyta lykilorði");
    await waitFor(() => dropToken());
    await screen.findByText("Login page");
  });
});
