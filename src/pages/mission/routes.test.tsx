import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, useLocation } from "react-router-dom";
import { missionRoutes } from "./routes";

// No JSX in these, because the mocks are moved above what JSX needs.
jest.mock(".", () => ({ __esModule: true, default: () => "list" }));
jest.mock("./singleMission", () => ({
  __esModule: true,
  default: () => "visit",
}));

const Address = () => {
  const { pathname, search } = useLocation();
  return <p data-testid="address">{pathname + search}</p>;
};

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Address />
      <Routes>{missionRoutes}</Routes>
    </MemoryRouter>
  );

it.each([
  ["/mission", "list"],
  ["/Mission/", "list"],
  ["/mission/4821", "visit"],
])("shows %s", (path, page) => {
  renderAt(path);
  expect(screen.getByText(page)).toBeInTheDocument();
  expect(screen.getByTestId("address").textContent).toBe(path);
});

it.each([
  ["/Mission/?Id=4821", "/mission/4821", "visit"],
  ["/mission?id=4821", "/mission/4821", "visit"],
  ["/Mission/Default.aspx?Id=4821", "/mission/4821", "visit"],
  ["/Mission/Default.aspx", "/mission", "list"],
  ["/Mission/Default.aspx?Id=abc", "/mission", "list"],
  ["/mission?Id=abc", "/mission", "list"],
])("sends the old address %s to %s", (path, expected, page) => {
  renderAt(path);
  expect(screen.getByTestId("address").textContent).toBe(expected);
  expect(screen.getByText(page)).toBeInTheDocument();
});
