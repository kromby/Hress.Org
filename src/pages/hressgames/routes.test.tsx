import { render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, useLocation } from "react-router-dom";
import { hressGameRoutes } from "./routes";

// No JSX in these, because the mocks are moved above what JSX needs.
jest.mock(".", () => ({ __esModule: true, default: () => "game" }));
jest.mock("./challenge", () => ({
  __esModule: true,
  default: () => "challenge",
}));

const Address = () => {
  const { pathname, search } = useLocation();
  return <p data-testid="address">{pathname + search}</p>;
};

it.each([
  ["/hressgames", "/hressgames", "game"],
  ["/HressGames/", "/HressGames/", "game"],
  ["/hressgames/5138", "/hressgames/5138", "game"],
  ["/hressgames/challenges/4798", "/hressgames/challenges/4798", "challenge"],
  ["/HressGames/?Id=5138", "/hressgames/5138", "game"],
  ["/hressgames?id=5138", "/hressgames/5138", "game"],
  ["/HressGames/Default.aspx?Id=5138", "/hressgames/5138", "game"],
  ["/HressGames/Default.aspx", "/hressgames", "game"],
  [
    "/HressGames/Challenge.aspx?Id=4798",
    "/hressgames/challenges/4798",
    "challenge",
  ],
  ["/HressGames/Challenge.aspx?Id=abc", "/hressgames", "game"],
  ["/HressGames/Challenge.aspx", "/hressgames", "game"],
  ["/HressGames/?Id=abc", "/hressgames", "game"],
])("opens %s at %s", (path, expected, page) => {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Address />
      <Routes>{hressGameRoutes}</Routes>
    </MemoryRouter>
  );
  expect(screen.getByTestId("address").textContent).toBe(expected);
  expect(screen.getByText(page)).toBeInTheDocument();
});
