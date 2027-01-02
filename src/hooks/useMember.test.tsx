import type { Mocked } from "vitest";
import { ReactNode } from "react";
import { renderHook, waitFor } from "@testing-library/react";
import axios from "axios";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext } from "../context/auth";
import { useBirthdays } from "./useBirthdays";
import { useMemberProfile } from "./useMemberProfile";

vi.mock("axios");
vi.mock("react-global-configuration", () => ({
  default: {
  get: () => "http://localhost:7072",
},
}));

const mockedAxios = axios as Mocked<typeof axios>;
const headers = { "X-Custom-Authorization": "token secret-jwt" };

const createWrapper = (token?: string) => {
  const client = new QueryClient();
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <AuthContext.Provider
        value={{
          authTokens: token ? { token } : undefined,
          setAuthTokens: vi.fn(),
        }}
      >
        {children}
      </AuthContext.Provider>
    </QueryClientProvider>
  );
};

beforeEach(() => vi.clearAllMocks());

it("asks for the birthdays of all the groups", async () => {
  const birthdays = [{ user: { id: 1 }, date: "1978-12-28" }];
  mockedAxios.get.mockResolvedValue({ data: birthdays });

  const { result } = renderHook(
    () => useBirthdays(["US_L_HRESS", "US_L_FRND"]),
    { wrapper: createWrapper("secret-jwt") }
  );

  await waitFor(() => expect(result.current.data).toEqual(birthdays));
  expect(mockedAxios.get).toHaveBeenCalledWith(
    "http://localhost:7072/api/users/birthdays?role=US_L_HRESS&role=US_L_FRND&count=6",
    { headers }
  );
});

it("asks for the member's profile", async () => {
  const profile = { user: { id: 2630 }, contacts: [], photos: [] };
  mockedAxios.get.mockResolvedValue({ data: profile });

  const { result } = renderHook(() => useMemberProfile(2630), {
    wrapper: createWrapper("secret-jwt"),
  });

  await waitFor(() => expect(result.current.data).toEqual(profile));
  expect(mockedAxios.get).toHaveBeenCalledWith(
    "http://localhost:7072/api/users/2630/profile",
    { headers }
  );
});

it("fetches nothing when logged out", () => {
  const wrapper = createWrapper();
  renderHook(() => useBirthdays(["US_L_HRESS"]), { wrapper });
  renderHook(() => useMemberProfile(2630), { wrapper });
  expect(mockedAxios.get).not.toHaveBeenCalled();
});

it("fetches no profile without a valid ID", () => {
  renderHook(() => useMemberProfile(NaN), {
    wrapper: createWrapper("secret-jwt"),
  });
  expect(mockedAxios.get).not.toHaveBeenCalled();
});
