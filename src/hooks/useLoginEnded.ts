import { useLayoutEffect } from "react";
import axios, { AxiosError } from "axios";

interface Tokens {
  token?: string;
}

// The login has been ended (logged out everywhere, or a new password), or the token is no longer valid.
const REASONS = ["login_ended", "login_required"];

/** Drops the token when our API refuses it. Other 401s are left to each page. */
export const useLoginEnded = (
  setAuthTokens: (
    update: (current: Tokens | undefined) => Tokens | undefined
  ) => void,
  clearCaches: () => void
) => {
  // Layout effect: runs before the pages' own effects send their first requests.
  useLayoutEffect(() => {
    const id = axios.interceptors.response.use(
      undefined,
      (error: AxiosError<{ error?: string }>) => {
        const header = error.config?.headers?.["X-Custom-Authorization"];
        if (
          error.response?.status === 401 &&
          REASONS.includes(error.response.data?.error ?? "") &&
          header
        ) {
          const token = String(header).replace(/^token /, "");
          // Compare both: another tab may have logged out or in, and a late answer must not end a new login.
          const stored = JSON.parse(localStorage.getItem("tokens") ?? "null");
          if (stored?.token === token) localStorage.removeItem("tokens");
          clearCaches();
          setAuthTokens((current) =>
            current?.token === token ? undefined : current
          );
        }
        return Promise.reject(error);
      }
    );
    return () => axios.interceptors.response.eject(id);
  }, []);
};
