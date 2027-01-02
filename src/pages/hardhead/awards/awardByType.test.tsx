import type { Mock } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import axios from "axios";
import AwardsByType from "./awardByType";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedGet = axios.get as Mock;

describe("AwardsByType", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("loads all winners for the award in one call instead of one per year", async () => {
    mockedGet.mockImplementation((url: string) => {
      if (url === "http://localhost:7072/api/hardhead/awards/361") {
        return Promise.resolve({
          data: {
            id: 361,
            name: "Mynd ársins",
            winners: { id: 361, href: "/api/hardhead/awards/361/winners" },
            years: [
              { id: 1002, name: "2026", guestCount: 14 },
              { id: 1001, name: "2025", guestCount: 12 },
              { id: 1000, name: "2024", guestCount: 11 },
            ],
          },
        });
      }

      if (url === "http://localhost:7072/api/hardhead/awards/361/winners") {
        return Promise.resolve({
          data: [
            {
              id: 1,
              year: 2026,
              position: 1,
              value: 4.8,
              text: "Commando",
              winner: { id: 10, username: "jon" },
            },
            {
              id: 2,
              year: 2025,
              position: 1,
              value: 4.6,
              text: "Predator",
              winner: { id: 11, username: "gunnar" },
            },
          ],
        });
      }

      return Promise.reject(new Error(`Unexpected url: ${url}`));
    });

    render(
      <MemoryRouter initialEntries={["/hardhead/awards/361"]}>
        <Routes>
          <Route path="/hardhead/awards/:id" element={<AwardsByType />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText("Commando")).toBeInTheDocument();
    expect(screen.getByText("Predator")).toBeInTheDocument();
    await waitFor(() => expect(mockedGet).toHaveBeenCalledTimes(2));
  });

  it("displays an error when the winners request fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mockedGet.mockImplementation((url: string) => {
      if (url === "http://localhost:7072/api/hardhead/awards/361") {
        return Promise.resolve({
          data: {
            id: 361,
            name: "Mynd ársins",
            winners: { id: 361, href: "/api/hardhead/awards/361/winners" },
            years: [{ id: 1002, name: "2026", guestCount: 14 }],
          },
        });
      }

      return Promise.reject(new Error("Server unavailable"));
    });

    render(
      <MemoryRouter initialEntries={["/hardhead/awards/361"]}>
        <Routes>
          <Route path="/hardhead/awards/:id" element={<AwardsByType />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText(/Error:/)).toBeInTheDocument();
  });
});
