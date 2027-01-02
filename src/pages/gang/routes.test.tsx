import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, useLocation } from "react-router-dom";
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

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Address />
      <Routes>{gangRoutes}</Routes>
    </MemoryRouter>
  );

it.each([
  ["/gang", "list"],
  ["/Gang/", "list"],
  ["/gang/2630", "member"],
])("opens %s", (path, page) => {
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
