import { useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthContext } from "../../context/auth";
import { disablePush } from "../notifications/push";
import { redirect } from "../../utils/redirect";
import Profile from ".";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({
  get: (key: string) => (key === "authPath" ? "https://auth.test" : ""),
}));
jest.mock("../notifications/push", () => ({ disablePush: jest.fn() }));
jest.mock("../../utils/redirect");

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
    jest.clearAllMocks();
    (axios.get as jest.Mock).mockResolvedValue({
      data: { transactions: [], balance: 0 },
    });
    (disablePush as jest.Mock).mockResolvedValue(null);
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
