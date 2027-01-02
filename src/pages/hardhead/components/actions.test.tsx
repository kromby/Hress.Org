import type { Mock } from "vitest";
import { render, screen } from "@testing-library/react";
import axios from "axios";
import { AuthContext } from "../../../context/auth";
import HardheadActions from "./actions";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedGet = axios.get as Mock;

const sampleActions = [
  {
    id: 9000,
    name: "Breyta",
    description: "Settu inn nýjar upplýsingar um harðhausakvöldið",
    link: { id: 9000, href: "/hardhead/123/edit" },
  },
];

const renderActions = (props: Record<string, unknown> = {}) =>
  render(
    <AuthContext.Provider
      value={{ authTokens: { token: "abc" }, setAuthTokens: vi.fn() }}
    >
      <HardheadActions id={123} {...props} />
    </AuthContext.Provider>
  );

describe("HardheadActions", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("renders preloaded actions without calling the API", () => {
    renderActions({ initialActions: sampleActions });

    expect(screen.getByRole("link", { name: "Breyta" })).toHaveAttribute(
      "href",
      "/hardhead/123/edit"
    );
    expect(mockedGet).not.toHaveBeenCalled();
  });

  it("does not call the API when preloaded actions are empty", () => {
    renderActions({ initialActions: [] });

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(mockedGet).not.toHaveBeenCalled();
  });

  it("fetches actions when initialActions is not provided", async () => {
    mockedGet.mockResolvedValueOnce({ data: sampleActions });

    renderActions();

    expect(
      await screen.findByRole("link", { name: "Breyta" })
    ).toBeInTheDocument();
    expect(mockedGet).toHaveBeenCalledWith(
      "http://localhost:7072/api/hardhead/123/actions",
      { headers: { "X-Custom-Authorization": "token abc" } }
    );
  });
});
