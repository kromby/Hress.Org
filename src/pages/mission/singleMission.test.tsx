import type { Mocked } from "vitest";
import { render, screen, within } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { MissionDetails } from "../../types/mission";
import SingleMission from "./singleMission";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: { get: () => "" },
}));

const mockedAxios = axios as Mocked<typeof axios>;

const kromby = { id: 2630, username: "Kromby" };
const gummi = { id: 2627, username: "Gummi" };

// What the API leaves out when it is empty or 0 is missing here too.
const sparse = {
  mission: {
    id: 4868,
    number: 45,
    location: "Skeifan",
    date: "2009-06-06T00:00:00",
    dateString: "6. júní 2009",
  },
  attendees: [],
  photos: [],
  comments: [],
} as MissionDetails;

const full = {
  mission: {
    ...sparse.mission,
    description: "Stór og björt búð",
    commentCount: 2,
    averageRating: 6,
  },
  attendees: [kromby],
  photos: [{ id: 5, href: "/api/images/5/content" }],
  comments: [
    {
      id: 1,
      user: kromby,
      text: "Gott <b>úrval</b>",
      dateString: "7. júní 2009",
      rating: 8,
    },
    { id: 2, user: gummi, text: "Lokað", dateString: "8. júní 2009" },
  ],
} as unknown as MissionDetails;

const renderAt = (path = "/mission/4868") =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/mission/:id" element={<SingleMission />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );

const renderMission = async (
  details: MissionDetails,
  title = "45. Skeifan"
) => {
  mockedAxios.get.mockResolvedValue({ data: details });
  renderAt();
  await screen.findByRole("heading", { name: title });
};

const comment = (text: string) =>
  within(screen.getByText(text).closest("li") as HTMLElement);

beforeEach(() => vi.clearAllMocks());

it("shows the visit", async () => {
  await renderMission(full);

  expect(screen.getByText("6. júní 2009")).toBeInTheDocument();
  expect(screen.getByText("Stór og björt búð")).toBeInTheDocument();
  expect(
    screen.getByRole("img", { name: "Einkunn: 6 af 10" })
  ).toBeInTheDocument();
  const attendees = screen.getByText("Mættir").nextElementSibling;
  expect(
    within(attendees as HTMLElement).getByRole("link", { name: "Kromby" })
  ).toHaveAttribute("href", "/gang/2630");
  expect(document.title).toBe("45. Skeifan | Hress.Org");
  expect(mockedAxios.get).toHaveBeenCalledWith("/api/missions/4868");
});

it("shows each comment with that person's rating", async () => {
  await renderMission(full);

  const rated = comment("Gott <b>úrval</b>");
  expect(rated.getByRole("link", { name: "Kromby" })).toHaveAttribute(
    "href",
    "/gang/2630"
  );
  expect(rated.getByText("7. júní 2009")).toBeInTheDocument();
  expect(
    rated.getByRole("img", { name: "Einkunn: 8 af 10" })
  ).toBeInTheDocument();

  const unrated = comment("Lokað");
  expect(unrated.getByRole("link", { name: "Gummi" })).toBeInTheDocument();
  expect(unrated.queryByRole("img")).not.toBeInTheDocument();
});

it("shows <br> in the old texts as line breaks", async () => {
  await renderMission({
    ...full,
    mission: {
      ...full.mission,
      description: "Eitt<BR>tvö<br/>\r\nþrjú<br />.",
    },
    comments: [{ ...full.comments[0], text: "Já<br>nei" }],
  });

  const text = (start: string) =>
    screen.getByText((content) => content.startsWith(start)).textContent;
  expect(text("Eitt")).toBe("Eitt\ntvö\nþrjú\n.");
  expect(text("Já")).toBe("Já\nnei");
});

it("opens photos in full size in a new tab", async () => {
  await renderMission(full);

  const link = screen.getByRole("link", { name: /^Mynd / });
  expect(link).toHaveAttribute("href", "/api/images/5/content");
  expect(link).toHaveAttribute("target", "_blank");
});

it("leaves out empty parts", async () => {
  await renderMission(sparse);

  ["Mættir", "Myndir", "Athugasemdir"].forEach((text) =>
    expect(screen.queryByText(text)).not.toBeInTheDocument()
  );
  expect(screen.queryByRole("img")).not.toBeInTheDocument();
});

it("shows only the number when the shop is unknown", async () => {
  await renderMission(
    {
      ...sparse,
      mission: { ...sparse.mission, number: 12, location: undefined },
    },
    "12."
  );

  expect(document.title).toBe("12. | Hress.Org");
});

it("links back to the list", async () => {
  await renderMission(full);

  expect(screen.getByRole("link", { name: "Öll mission" })).toHaveAttribute(
    "href",
    "/mission"
  );
});

it("says so when the visit doesn't exist", async () => {
  mockedAxios.get.mockRejectedValue({ response: { status: 404 } });
  renderAt();

  expect(
    await screen.findByText("Þetta mission fannst ekki.")
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Öll mission" })).toBeInTheDocument();
});

it("says so when the request fails", async () => {
  mockedAxios.get.mockRejectedValue({ response: { status: 500 } });
  renderAt();

  expect(
    await screen.findByText("Ekki tókst að sækja síðuna.")
  ).toBeInTheDocument();
});

it("doesn't say the visit is missing when the browser is offline", () => {
  onlineManager.setOnline(false);
  try {
    renderAt();

    expect(screen.getByText("Ekki tókst að sækja síðuna.")).toBeInTheDocument();
  } finally {
    onlineManager.setOnline(true);
  }
});

it("doesn't ask for a visit with an invalid ID", () => {
  renderAt("/mission/abc");

  expect(screen.getByText("Þetta mission fannst ekki.")).toBeInTheDocument();
  expect(mockedAxios.get).not.toHaveBeenCalled();
});
