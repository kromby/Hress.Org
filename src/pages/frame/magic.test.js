import { StrictMode } from "react";
import { render, screen } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthContext } from "../../context/auth";
import Magic from "./magic";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: (key) => (key === "authPath" ? "https://auth.test" : ""),
},
}));

const setAuthTokens = vi.fn();

const renderMagic = () =>
  render(
    <StrictMode>
      <AuthContext.Provider value={{ setAuthTokens }}>
        <MemoryRouter initialEntries={["/login/magic?code=abc&path=/hardhead"]}>
          <Routes>
            <Route path="/login/magic" element={<Magic />} />
            <Route path="/hardhead" element={<p>Hardhead</p>} />
            <Route path="/" element={<p>Front page</p>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>
    </StrictMode>
  );

describe("login with a code from the old site", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it("sends the code to the auth service once, and opens the page", async () => {
    axios.post.mockResolvedValue({ data: "jwt" });
    renderMagic();
    expect(await screen.findByText("Hardhead")).toBeInTheDocument();
    expect(axios.post).toHaveBeenCalledTimes(1);
    expect(axios.post).toHaveBeenCalledWith(
      "https://auth.test/api/authenticate",
      { code: "abc" }
    );
    expect(setAuthTokens.mock.calls).toEqual([[{ token: "jwt" }]]);
  });

  it("opens the front page, logged out, when the code is refused", async () => {
    axios.post.mockRejectedValue(new Error("boom"));
    renderMagic();
    expect(await screen.findByText("Front page")).toBeInTheDocument();
    expect(setAuthTokens.mock.calls).toEqual([[]]);
  });
});
