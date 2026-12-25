import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import MainSidebar from "./mainSidebar";

jest.mock("./onthisday", () => {
  const React = require("react");
  return () => React.createElement("div", { "data-testid": "on-this-day" });
});
jest.mock("../hardhead/components/nexthardhead", () => {
  const React = require("react");
  return () => React.createElement("div", { "data-testid": "next-hardhead" });
});

const mockUseEvents = jest.fn();
jest.mock("../../hooks/useEvents", () => ({
  useEvents: () => mockUseEvents(),
}));

const getMiniPosts = (container: HTMLElement): Element => {
  const miniPosts = container.querySelector(".mini-posts");
  if (!miniPosts) {
    throw new Error("The sidebar has no mini posts");
  }
  return miniPosts;
};

describe("MainSidebar", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("renders UpcomingEvents above OnThisDay when events exist", () => {
    mockUseEvents.mockReturnValue({
      data: [
        {
          id: 1,
          name: "Harðhaus #250",
          date: "2026-01-10T20:00:00",
          startTimeString: "20:00",
          isPublic: true,
        },
      ],
      isError: false,
    });

    const { container } = render(
      <MemoryRouter>
        <MainSidebar />
      </MemoryRouter>
    );

    const miniPosts = getMiniPosts(container);
    const upcoming = screen.getByTestId("upcoming-events");
    const onThisDay = screen.getByTestId("on-this-day");
    const nextHardhead = screen.getByTestId("next-hardhead");

    expect(Array.from(miniPosts.children)).toEqual([
      upcoming,
      onThisDay,
      nextHardhead,
    ]);
  });

  it("shows no upcoming-events box when there are no events", () => {
    mockUseEvents.mockReturnValue({
      data: [],
      isError: false,
    });

    const { container } = render(
      <MemoryRouter>
        <MainSidebar />
      </MemoryRouter>
    );

    const miniPosts = getMiniPosts(container);
    expect(screen.queryByTestId("upcoming-events")).not.toBeInTheDocument();
    expect(Array.from(miniPosts.children)).toEqual([
      screen.getByTestId("on-this-day"),
      screen.getByTestId("next-hardhead"),
    ]);
  });
});
