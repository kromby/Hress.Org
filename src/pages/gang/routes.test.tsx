import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { AuthContext } from "../../context/auth";
import { gangRoutes } from "./routes";

// No JSX in these, because the mocks are moved above what JSX needs.
jest.mock(".", () => ({ __esModule: true, default: () => "list" }));
jest.mock("./member", () => ({
  __esModule: true,
  default: () => "member",
}));
jest.mock("../frame/legacyFrame", () => ({
  __esModule: true,
  default: () => "old site",
}));

const Address = () => <p data-testid="address">{useLocation().pathname}</p>;

const renderAt = (path: string, loggedIn = true) =>
  render(
    <AuthContext.Provider
      value={{ authTokens: loggedIn ? { token: "jwt" } : undefined }}
    >
      <MemoryRouter initialEntries={[path]}>
        <Address />
        <Routes>
          {gangRoutes}
          <Route path="login" element={<p>login</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );

it.each([
  ["/gang", "list"],
  ["/Gang/", "list"],
  ["/gang/2630", "member"],
])("shows %s only when logged in", (path, page) => {
  const { unmount } = renderAt(path, false);
  expect(screen.getByText("login")).toBeInTheDocument();
  expect(screen.queryByText(page)).not.toBeInTheDocument();
  unmount();

  renderAt(path);
  expect(screen.getByText(page)).toBeInTheDocument();
});

it.each([
  ["/Gang/Single.aspx?id=2630", "/gang/2630"],
  ["/Gang/Single.aspx?Id=2630", "/gang/2630"],
  ["/Gang/Single.aspx", "/gang"],
  ["/Gang/Single.aspx?id=abc", "/gang"],
])("sends the old address %s to %s", (path, expected) => {
  renderAt(path);
  expect(screen.getByTestId("address").textContent).toBe(expected);
});

it("keeps the old profile on the old site", () => {
  renderAt("/Gang/Profile/MyProfile.aspx?legacy=true");
  expect(screen.getByText("old site")).toBeInTheDocument();
});
