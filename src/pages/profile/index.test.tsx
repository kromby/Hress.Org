import type { Mock } from "vitest";
import { render, screen } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "../../context/auth";
import Profile from ".";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: (key: string) => (key === "authPath" ? "https://auth.test" : ""),
},
}));

it("links to the auth service to change the password", async () => {
  (axios.get as Mock).mockResolvedValue({
    data: { balance: 0, transactions: [] },
  });
  render(
    <AuthContext.Provider value={{ authTokens: { token: "jwt" } } as never}>
      <MemoryRouter>
        <Profile />
      </MemoryRouter>
    </AuthContext.Provider>
  );
  const link = (await screen.findByText("Breyta lykilorði")).closest("a");
  expect(link?.getAttribute("href")).toMatch(
    /^https:\/\/auth\.test\/password\?client_id=hress-org&return_uri=/
  );
});
