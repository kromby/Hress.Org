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

const respond = (url: string) => {
  const query = new URLSearchParams(url.split("?")[1]);
  const periods = ["All", "Last10", "Last5", "Last2", "ThisYear"];
  return {
    data: {
      typeName: query.get("attendanceType") === "52" ? "gestur" : "gestgjafi",
      periodTypeName: periods[Number(query.get("periodType"))],
      list: [{ attendedCount: 7, firstAttendedString: "1. janúar 2001" }],
    },
  };
};

describe("UserStatistics", () => {
  afterEach(() => jest.restoreAllMocks());

  it("leaves out the row of a request that fails and shows the rest", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    mockedGet.mockImplementation((url: string) =>
      url.endsWith("attendanceType=52&periodType=1") ||
      url.endsWith("attendanceType=53&periodType=4")
        ? Promise.reject(new Error("Request aborted"))
        : Promise.resolve(respond(url))
    );

    render(<UserStatistics id={2637} />);

    expect(
      await screen.findByText("gestgjafi síðustu 2 ár")
    ).toBeInTheDocument();
    await waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(10));
    // The header and the eight requests that succeeded
    expect(screen.getAllByRole("row")).toHaveLength(9);
    expect(screen.queryByText("gestur síðustu 10 ár")).not.toBeInTheDocument();
  });
});
