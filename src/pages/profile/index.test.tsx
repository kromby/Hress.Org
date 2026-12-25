import { render, screen } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "../../context/auth";
import Profile from ".";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({
  get: (key: string) => (key === "authPath" ? "https://auth.test" : ""),
}));

it("links to the auth service to change the password", async () => {
  (axios.get as jest.Mock).mockResolvedValue({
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
