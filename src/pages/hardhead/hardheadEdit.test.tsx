import type { Mocked } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthContext } from "../../context/auth";
import HardheadEdit from "./hardheadEdit";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));
vi.mock("../../hooks/useUsers", () => ({
  useUsers: () => ({ users: [] }),
  UserRole: { Hardhead: "Hardhead" },
}));
vi.mock("../../components", async () => {
  const { createElement } = await vi.importActual<typeof import("react")>("react");
  return {
    Post: ({ title, body }: { title: string; body: React.ReactNode[] }) =>
      createElement("div", null, createElement("h2", null, title), ...body),
  };
});
vi.mock("./components/movieEdit", () => ({ default: () => null }));
vi.mock("./components/guestsEdit", () => ({ default: () => null }));
vi.mock("./components/nightEvent", () => ({
  default: ({
    id,
    hasUnsavedChanges,
  }: {
    id: number;
    hasUnsavedChanges: boolean;
  }) => `Event of ${id}, ${hasUnsavedChanges ? "unsaved" : "saved"}`,
}));

const mockedAxios = axios as Mocked<typeof axios>;

const night = (date: unknown) => ({
  id: 42,
  number: 42,
  name: "Harðhausakvöld 42",
  date,
  dateString: "18. desember 2026",
  guestCount: 5,
  host: { id: 1 },
  description: "Gott kvöld",
  location: "Heima",
});

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/hardhead/42/edit"]}>
      <AuthContext.Provider
        value={
          { authTokens: { token: "tok" }, setAuthTokens: vi.fn() } as never
        }
      >
        <Routes>
          <Route path="/hardhead/:hardheadID/edit" element={<HardheadEdit />} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
  );

describe("HardheadEdit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("shows the night's date and time in the picker", async () => {
    mockedAxios.get.mockResolvedValue({ data: night("2026-12-18T20:00:00") });

    renderPage();

    expect(await screen.findByText("Harðhausakvöld 42")).toBeInTheDocument();
    expect(screen.getByDisplayValue("18.12.2026 20:00")).toBeInTheDocument();
  });

  it("counts the night as unsaved until the save is done", async () => {
    mockedAxios.get.mockResolvedValue({ data: night("2026-12-18T20:00:00") });
    let finish: (value: unknown) => void = () => undefined;
    mockedAxios.put.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    renderPage();
    expect(await screen.findByText(/Event of 42, saved/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Staðsetning"), {
      target: { value: "Bláskógar 3" },
    });
    expect(screen.getByText(/42, unsaved/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Vista kvöld" }));
    expect(mockedAxios.put).toHaveBeenCalled();
    expect(screen.getByText(/42, unsaved/)).toBeInTheDocument();

    await act(async () => {
      finish({});
      await Promise.resolve();
    });
    expect(screen.getByText(/42, saved/)).toBeInTheDocument();
  });

  it.each([undefined, null, "not a date"])(
    "does not crash when the night's date is %p",
    async (date) => {
      mockedAxios.get.mockResolvedValue({ data: night(date) });

      renderPage();

      expect(await screen.findByText("Harðhausakvöld 42")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Vista kvöld" })
      ).toBeDisabled();
    }
  );
});
