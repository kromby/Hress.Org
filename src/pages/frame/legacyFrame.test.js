import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { AuthContext } from "../../context/auth";
import LegacyFrame from "./legacyFrame";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: (key) => (key === "authPath" ? "https://auth.test" : "https://api.test"),
},
}));
vi.mock("query-string", () => ({
  __esModule: true,
  default: { parse: (s) => Object.fromEntries(new URLSearchParams(s)) },
}));

const originalLocation = window.location;
const replace = vi.fn();

const Login = () => {
  const { state } = useLocation();
  return <p>Login, then {state.from}</p>;
};

const Site = () => {
  const [authTokens, setAuthTokens] = useState({ token: "jwt" });
  return (
    <AuthContext.Provider value={{ authTokens, setAuthTokens }}>
      <p>{authTokens ? "Has token" : "No token"}</p>
      <MemoryRouter initialEntries={["/gang/x.aspx?legacy=true"]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="*" element={<LegacyFrame />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
};

describe("LegacyFrame", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { replace },
    });
  });
  afterEach(() =>
    Object.defineProperty(window, "location", {
      configurable: true,
      value: originalLocation,
    })
  );

  it("goes to the old site with a code from the auth service", async () => {
    axios.post.mockResolvedValue({ data: "code" });
    render(<Site />);
    await waitFor(() =>
      expect(replace).toHaveBeenCalledWith(
        "https://hress.azurewebsites.net/magic/?code=code&path=/gang/x.aspx"
      )
    );
    expect(axios.post).toHaveBeenCalledWith(
      "https://auth.test/api/authenticate/magic",
      {},
      { headers: { "X-Custom-Authorization": "token jwt" } }
    );
  });

  it("asks for a new login when the auth service refuses the token, and then comes back", async () => {
    axios.post.mockRejectedValue({ response: { status: 401 } });
    render(<Site />);
    await screen.findByText("Login, then /gang/x.aspx?legacy=true");
    screen.getByText("No token");
    expect(replace).not.toHaveBeenCalled();
  });
});
