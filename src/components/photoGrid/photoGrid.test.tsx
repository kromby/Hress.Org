import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PhotoGrid, { PhotoGridItem } from "./photoGrid";

vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const renderGrid = (item: Partial<PhotoGridItem>, singleRow?: boolean) =>
  render(
    <MemoryRouter>
      <PhotoGrid
        items={[{ id: 1, alt: "Kromby", ...item }]}
        singleRow={singleRow}
      />
    </MemoryRouter>
  );

it("links to the item's page", () => {
  renderGrid({ title: "Kromby", text: "Guðjón", to: "/gang/2630" });

  const link = screen.getByRole("link");
  expect(link).toHaveAttribute("href", "/gang/2630");
  expect(link).toHaveTextContent("Kromby");
  expect(link).toHaveTextContent("Guðjón");
});

it("links to an address in a new tab", () => {
  renderGrid({ href: "/api/images/5/content" });

  const link = screen.getByRole("link", { name: "Kromby" });
  expect(link).toHaveAttribute("href", "/api/images/5/content");
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

it("prefers the item's page to its address", () => {
  renderGrid({ to: "/gang/2630", href: "/api/images/5/content" });

  expect(screen.getByRole("link")).toHaveAttribute("href", "/gang/2630");
});

it("has no link when the item has no page", () => {
  renderGrid({ photoHref: "/api/images/5/content" });

  expect(screen.queryByRole("link")).not.toBeInTheDocument();
  expect(screen.getByAltText("Kromby")).toHaveAttribute(
    "src",
    "http://localhost:7072/api/images/5/content?width=200&height=200"
  );
});

it("shows the bottle cap when there is no photo", () => {
  renderGrid({});

  expect(screen.getByAltText("Kromby")).toHaveAttribute(
    "src",
    "http://localhost:7072/api/images/278634/content?width=200&height=200"
  );
});

it("marks a grid that shows only its first row", () => {
  renderGrid({}, true);
  expect(screen.getByRole("list")).toHaveClass("photo-grid-single-row");
});

it("shows every row by default", () => {
  renderGrid({});
  expect(screen.getByRole("list")).not.toHaveClass("photo-grid-single-row");
});
