import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { NewsEntity } from "../../../types/newsEntity";
import NewsPost from "./newsPost";

jest.mock("react-global-configuration", () => ({
  get: () => "http://localhost:7072",
}));

const makeNews = (commentCount?: number): NewsEntity =>
  ({
    id: 42,
    name: "Stórfrétt",
    inserted: new Date("2026-11-22T12:00:00Z"),
    insertedString: "22. nóvember 2026",
    author: { id: 7, username: "kromby" },
    content: "<p>Texti</p>",
    commentCount,
  }) as NewsEntity;

describe("NewsPost", () => {
  it.each([
    [undefined, "Engar athugasemdir"],
    [0, "Engar athugasemdir"],
    [1, "1 athugasemd"],
    [2, "2 athugasemdir"],
    [11, "11 athugasemdir"],
    [21, "21 athugasemd"],
  ])(
    "shows comment count (%s -> %s) linked to /news/42 when linked is true",
    (count, expected) => {
      render(
        <MemoryRouter>
          <NewsPost singleNews={makeNews(count)} linked />
        </MemoryRouter>
      );

      const link = screen.getByRole("link", { name: expected });
      expect(link).toHaveAttribute("href", "/news/42");
    }
  );

  it("hides the comment count link when linked is false", () => {
    render(
      <MemoryRouter>
        <NewsPost singleNews={makeNews(3)} linked={false} />
      </MemoryRouter>
    );

    expect(
      screen.queryByRole("link", { name: /athugasemd/i })
    ).not.toBeInTheDocument();
  });
});
