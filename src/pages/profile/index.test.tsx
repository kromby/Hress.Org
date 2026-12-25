import { render, screen } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "../../context/auth";
import Profile from ".";

jest.mock("axios");
jest.mock("react-global-configuration", () => ({
  get: (key: string) => (key === "authPath" ? "https://auth.test" : ""),
}));

const passwordLink = async (authTokens: object) => {
  (axios.get as jest.Mock).mockResolvedValue({
    data: { balance: 0, transactions: [] },
  });
  render(
    <AuthContext.Provider value={{ authTokens } as never}>
      <MemoryRouter>
        <Profile />
      </MemoryRouter>
    </AuthContext.Provider>
  );
  return (await screen.findByText("Breyta lykilorði")).closest("a");
};

describe("Profile change password link", () => {
  it("stays on the site after the old login", async () => {
    expect(await passwordLink({ token: "jwt" })).toHaveAttribute(
      "href",
      "/profile/password"
    );
  });

  it("goes to the auth service after a login there", async () => {
    const link = await passwordLink({ token: "jwt", viaAuthService: true });
    expect(link?.getAttribute("href")).toMatch(
      /^https:\/\/auth\.test\/password\?client_id=hress-org&return_uri=/
    );
  });
});
