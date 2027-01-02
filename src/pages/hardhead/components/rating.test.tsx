import type { Mock } from "vitest";
import { render, screen } from "@testing-library/react";
import axios from "axios";
import { AuthContext } from "../../../context/auth";
import HardheadRating from "./rating";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedGet = axios.get as Mock;

const sampleRatings = {
  readonly: true,
  ratings: [
    {
      code: "REP_C_RTNG",
      name: "Einkunn",
      averageRating: 4.5,
      numberOfRatings: 10,
      myRating: 5,
    },
    {
      code: "REP_C_MRTNG",
      name: "Einkunn myndar",
      averageRating: 3.8,
      numberOfRatings: 9,
      myRating: 4,
    },
  ],
};

const renderRating = (props: Partial<React.ComponentProps<typeof HardheadRating>> = {}) =>
  render(
    <AuthContext.Provider
      value={{ authTokens: { token: "abc" }, setAuthTokens: vi.fn() }}
    >
      <HardheadRating
        id={123}
        nightRatingVisible
        movieRatingVisible
        {...props}
      />
    </AuthContext.Provider>
  );

describe("HardheadRating", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("uses preloaded ratings without calling the API", () => {
    renderRating({ initialRatings: sampleRatings });

    expect(screen.getByText(/10 atkvæði/)).toBeInTheDocument();
    expect(screen.getByText(/9 atkvæði/)).toBeInTheDocument();
    expect(mockedGet).not.toHaveBeenCalled();
  });

  it("fetches ratings when initialRatings is not provided", async () => {
    mockedGet.mockResolvedValueOnce({ data: sampleRatings });

    renderRating();

    expect(await screen.findByText(/10 atkvæði/)).toBeInTheDocument();
    expect(mockedGet).toHaveBeenCalledWith(
      "http://localhost:7072/api/hardhead/123/ratings",
      { headers: { "X-Custom-Authorization": "token abc" } }
    );
  });
});
