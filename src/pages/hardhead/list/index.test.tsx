import type { Mocked } from "vitest";
import { render, screen } from "@testing-library/react";
import axios from "axios";
import MovieList from "./index";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));
vi.mock("react-device-detect", () => ({ isMobile: false }));
vi.mock("../../../components", async () => {
  const { createElement } = await vi.importActual<typeof import("react")>("react");
  return {
    Post: ({ title, body }: { title: string; body: React.ReactNode }) =>
      createElement("div", null, createElement("h2", null, title), body),
  };
});

const mockedAxios = axios as Mocked<typeof axios>;

describe("MovieList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders a night that has no movie registered", async () => {
    mockedAxios.get.mockResolvedValue({
      data: [
        {
          id: 7,
          number: 7,
          name: "Harðhausakvöld 7",
          dateString: "18. desember 2026",
          guestCount: 3,
          host: { id: 1, username: "kalli" },
        },
      ],
    });

    render(<MovieList />);

    expect(await screen.findByText(/Vantar upplýsingar/)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("shows the poster when the movie has one", async () => {
    mockedAxios.get.mockResolvedValue({
      data: [
        {
          id: 8,
          number: 8,
          name: "Harðhausakvöld 8",
          dateString: "18. desember 2026",
          guestCount: 3,
          host: { id: 1, username: "kalli" },
          movie: {
            name: "Die Hard",
            posterPhoto: { href: "/api/images/1/content" },
          },
        },
      ],
    });

    render(<MovieList />);

    const img = await screen.findByRole("img");
    expect(img).toHaveAttribute(
      "src",
      "http://localhost:7072/api/images/1/content?width=80"
    );
  });
});
