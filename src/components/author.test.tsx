import { ComponentType, ReactElement } from "react";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "../context/auth";
import Author from "./author";
import AuthorOldJs from "./authorOld";

vi.mock("react-global-configuration", () => ({
  default: { get: () => "" },
}));

// Its props have no types.
const AuthorOld = AuthorOldJs as unknown as ComponentType<{
  ID: number;
  Username: string;
  UserPath?: string;
}>;

const renderLink = (author: ReactElement) => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthContext.Provider value={{ authTokens: undefined }}>
        <MemoryRouter>{author}</MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
  return screen.getByRole("link");
};

it.each([
  [undefined, "/gang/2630"],
  ["/hardhead/users/", "/hardhead/users/2630"],
])("with the user path %s links to %s", (userPath, expected) => {
  expect(
    renderLink(<Author id={2630} username="Kromby" userPath={userPath} />)
  ).toHaveAttribute("href", expected);
});

it.each([
  [undefined, "/gang/2630"],
  ["/hardhead/users/", "/hardhead/users/2630"],
])("the old one with the user path %s links to %s", (userPath, expected) => {
  expect(
    renderLink(<AuthorOld ID={2630} Username="Kromby" UserPath={userPath} />)
  ).toHaveAttribute("href", expected);
});
