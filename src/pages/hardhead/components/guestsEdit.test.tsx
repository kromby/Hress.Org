import type { Mock } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import axios from "axios";
import GuestsEdit from "./guestsEdit";
import { AuthContext } from "../../../context/auth";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

describe("GuestsEdit", () => {
  let queryClient: QueryClient;

  const mockUsers = [
    { id: 1, name: "Host User" },
    { id: 2, name: "Existing Guest" },
    { id: 3, name: "Available Guest" },
  ];

  const mockGuests = [
    { id: 2, username: "Existing Guest", profilePhoto: undefined },
  ];

  const renderComponent = (props = {}) => {
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AuthContext.Provider value={{ authTokens: { token: "fake-token" } }}>
            <GuestsEdit
              hardheadID={10}
              users={mockUsers}
              hostId={1}
              {...props}
            />
          </AuthContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>
    );
  };

  beforeEach(() => {
    vi.clearAllMocks();
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
      },
    });
    (axios.get as Mock).mockResolvedValue({ data: mockGuests });
  });

  it("filters out host and existing guests from dropdown options", async () => {
    renderComponent();

    await waitFor(() => {
      const select = screen.getByRole("combobox");
      const options = Array.from(select.querySelectorAll("option")).map(
        (opt) => opt.textContent
      );
      expect(options).toContain("- Veldu gest? -");
      expect(options).toContain("Available Guest");
      expect(options).not.toContain("Host User");
      expect(options).not.toContain("Existing Guest");
    });
  });

  it("calls delete endpoint when guest remove button is clicked", async () => {
    (axios.delete as Mock).mockResolvedValueOnce({ status: 200 });

    renderComponent();

    await waitFor(() => {
      expect(screen.getByTitle("Fjarlægja gest")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByTitle("Fjarlægja gest"));

    await waitFor(() => {
      expect(axios.delete).toHaveBeenCalledWith(
        "http://localhost:7072/api/hardhead/10/guests/2",
        {
          headers: { "X-Custom-Authorization": "token fake-token" },
        }
      );
    });
  });
});
