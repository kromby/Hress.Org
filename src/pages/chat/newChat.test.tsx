import type { Mocked } from "vitest";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import axios from "axios";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../../context/auth";
import NewChat from "./newChat";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedAxios = axios as Mocked<typeof axios>;
const headers = { headers: { "X-Custom-Authorization": "token jwt" } };

const categories = [
  { id: 1, name: "Ölrýnir", chatCount: 3 },
  { id: 40367, name: "Tónlist", chatCount: 23, canCreate: true },
  { id: 28771, name: "Annað", canCreate: true },
];

const Address = () => <p data-testid="address">{useLocation().pathname}</p>;

const renderPage = async () => {
  const setAuthTokens = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/chat/new"]}>
        <AuthContext.Provider
          value={{ authTokens: { token: "jwt" }, setAuthTokens }}
        >
          <Address />
          <Routes>
            <Route path="/chat/new" element={<NewChat />} />
            <Route path="/chat/:id" element={null} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>
  );
  await screen.findByRole("option", { name: "Tónlist" });
  return setAuthTokens;
};

const name = () => screen.getByLabelText("Nafn") as HTMLInputElement;
const category = () => screen.getByLabelText("Flokkur") as HTMLSelectElement;
const create = () => screen.getByRole("button", { name: "Stofna" });
const fill = () => {
  fireEvent.change(name(), { target: { value: " Ný plata " } });
  fireEvent.change(category(), { target: { value: "40367" } });
};
const submit = () =>
  act(() => {
    fireEvent.click(create());
    return Promise.resolve();
  });

beforeEach(() => {
  vi.clearAllMocks();
  mockedAxios.get.mockResolvedValue({ data: categories });
});

describe("New chat (/chat/new)", () => {
  it("starts without a category and lists those that chats can be created in", async () => {
    await renderPage();

    expect(category()).toHaveValue("");
    expect(
      within(category())
        .getAllByRole("option")
        .map((o) => o.textContent)
    ).toEqual(["Veldu flokk", "Annað", "Tónlist"]);
  });

  it("needs both a name and a category", async () => {
    await renderPage();
    expect(create()).toBeDisabled();

    fireEvent.change(name(), { target: { value: "Ný plata" } });
    expect(create()).toBeDisabled();

    fireEvent.change(category(), { target: { value: "40367" } });
    expect(create()).toBeEnabled();

    fireEvent.change(name(), { target: { value: "  " } });
    expect(create()).toBeDisabled();
    expect(name()).toHaveAttribute("maxLength", "50");
  });

  it("creates the chat and opens it", async () => {
    mockedAxios.post.mockResolvedValue({ data: { id: 77, href: "/chat/77" } });
    await renderPage();
    fill();
    await submit();

    expect(mockedAxios.post).toHaveBeenCalledTimes(1);
    expect(mockedAxios.post).toHaveBeenCalledWith(
      "http://localhost:7072/api/chats",
      { name: "Ný plata", categoryID: 40367 },
      headers
    );
    expect(await screen.findByText("/chat/77")).toBeInTheDocument();
  });

  it("keeps the fields when it fails", async () => {
    mockedAxios.post.mockRejectedValue(new Error("boom"));
    await renderPage();
    fill();
    await submit();

    expect(
      await screen.findByText("Ekki tókst að stofna spjallið. Reyndu aftur.")
    ).toBeInTheDocument();
    expect(name()).toHaveValue(" Ný plata ");
    expect(category()).toHaveValue("40367");
    expect(create()).toBeEnabled();
  });

  it("signs out when the token is rejected", async () => {
    mockedAxios.post.mockRejectedValue(
      Object.assign(new Error("401"), { response: { status: 401 } })
    );
    const setAuthTokens = await renderPage();
    fill();
    await submit();

    await waitFor(() => expect(setAuthTokens).toHaveBeenCalledWith());
  });
});
