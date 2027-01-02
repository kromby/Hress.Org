import { render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import UserStatistics from "./userStatistics";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({
  __esModule: true,
  default: { get: () => "" },
}));
jest.mock("../../../components", () => ({
  Post: ({ body }: { body: React.ReactNode }) => body,
}));

const mockedGet = axios.get as jest.Mock;

const summaryResponse = [
  {
    typeName: "gestur",
    periodTypeName: "All",
    list: [{ attendedCount: 25, firstAttendedString: "1. janúar 2001" }],
  },
  {
    typeName: "gestur",
    periodTypeName: "Last10",
    list: [{ attendedCount: 12, firstAttendedString: "1. febrúar 2018" }],
  },
  {
    typeName: "gestgjafi",
    periodTypeName: "Last2",
    list: [{ attendedCount: 2, firstAttendedString: "1. mars 2025" }],
  },
  {
    typeName: "gestgjafi",
    periodTypeName: "ThisYear",
    list: [],
  },
];

describe("UserStatistics", () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it("loads all user statistics in a single summary request", async () => {
    mockedGet.mockResolvedValueOnce({ data: summaryResponse });

    render(<UserStatistics id={2637} />);

    expect(
      await screen.findByText("gestgjafi síðustu 2 ár")
    ).toBeInTheDocument();
    expect(screen.getByText("gestur frá upphafi")).toBeInTheDocument();
    expect(screen.getByText("gestgjafi þetta ár")).toBeInTheDocument();
    expect(mockedGet).toHaveBeenCalledTimes(1);
    expect(mockedGet).toHaveBeenCalledWith(
      "/api/hardhead/statistics/users/2637/summary"
    );
    // Header + 4 rows
    expect(screen.getAllByRole("row")).toHaveLength(5);
  });

  it("shows an error message without crashing when the summary request fails", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    mockedGet.mockRejectedValueOnce(new Error("Request aborted"));

    render(<UserStatistics id={2637} />);

    expect(
      await screen.findByText("Ekki tókst að sækja tölfræði.")
    ).toBeInTheDocument();
    await waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(1));
  });
});
