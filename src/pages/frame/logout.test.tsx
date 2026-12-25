import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthContext } from "../../context/auth";
import { createLoginUrl, logoutUrl } from "../../utils/authService";
import RequireLogin from "../beer/RequireLogin";
import { disablePush } from "../notifications/push";
import LoginPage from "./login";
import Menu from "./menu";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({ get: () => "" }));
jest.mock("../../utils/authService");
jest.mock("../notifications/push", () => ({ disablePush: jest.fn() }));

const originalLocation = window.location;
const replace = jest.fn();
let dropToken: () => void = () => undefined;

const Site = () => {
  const [authTokens, setAuthTokens] = useState<object | undefined>({
    token: "jwt",
  });
  dropToken = () => setAuthTokens(undefined);
  return (
    <AuthContext.Provider value={{ authTokens, setAuthTokens } as never}>
      <MemoryRouter initialEntries={["/members"]}>
        <Menu visible onClick={jest.fn()} />
        <Routes>
          <Route
            path="/members"
            element={
              <RequireLogin>
                <p>Members only</p>
              </RequireLogin>
            }
          />
          <Route path="/login" element={<LoginPage />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
};

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

describe("log out on a page that requires login", () => {
  beforeEach(() => {
    replace.mockClear();
    (axios.get as jest.Mock).mockResolvedValue({ data: [] });
    (createLoginUrl as jest.Mock).mockResolvedValue("https://auth.test/login");
    (logoutUrl as jest.Mock).mockReturnValue("https://auth.test/logout");
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { pathname: "/members", replace },
    });
  });
  afterEach(() => {
    Object.defineProperty(window, "location", {
      configurable: true,
      value: originalLocation,
    });
  });

  // Runs first: a log-out holds back logins for a few seconds.
  it("starts a login when only the token is gone", async () => {
    render(<Site />);
    await settle();
    act(() => dropToken());
    await settle();
    expect(replace.mock.calls).toEqual([["https://auth.test/login"]]);
  });

  it("only logs out", async () => {
    (disablePush as jest.Mock).mockResolvedValue(undefined);
    render(<Site />);
    await settle();
    fireEvent.click(screen.getByText("Útskráning"));
    await settle();
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(replace.mock.calls).toEqual([["https://auth.test/logout"]]);
  });

  it("only logs out when the token is refused meanwhile", async () => {
    let pushIsOff: (value?: unknown) => void = () => undefined;
    (disablePush as jest.Mock).mockReturnValue(
      new Promise((resolve) => (pushIsOff = resolve))
    );
    render(<Site />);
    await settle();
    fireEvent.click(screen.getByText("Útskráning"));
    act(() => dropToken());
    await settle();
    expect(replace).not.toHaveBeenCalled();
    pushIsOff();
    await settle();
    expect(replace.mock.calls).toEqual([["https://auth.test/logout"]]);
  });
});
