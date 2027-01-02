import type { Mock } from "vitest";
import { render, screen } from "@testing-library/react";
import axios from "axios";
import RulesSections from "./rulesSections";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedGet = axios.get as Mock;

describe("RulesSections", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("renders preloaded child rules without calling the API", () => {
    render(
      <RulesSections
        id={10}
        initialRules={[
          { id: 101, name: "Regla 1.1" },
          { id: 102, name: "Regla 1.2" },
        ]}
      />
    );

    expect(screen.getByText("Regla 1.1")).toBeInTheDocument();
    expect(screen.getByText("Regla 1.2")).toBeInTheDocument();
    expect(mockedGet).not.toHaveBeenCalled();
  });

  it("fetches child rules when initialRules is omitted", async () => {
    mockedGet.mockResolvedValueOnce({
      data: [{ id: 101, name: "Regla 1.1" }],
    });

    render(<RulesSections id={10} />);

    expect(await screen.findByText("Regla 1.1")).toBeInTheDocument();
    expect(mockedGet).toHaveBeenCalledWith(
      "http://localhost:7072/api/hardhead/rules/10"
    );
  });
});
