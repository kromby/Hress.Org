import { useEffect } from "react";
import { useAuth } from "../context/auth";

/** Drops a token the API has rejected, so that the page asks for a new login. */
export const useSignOutOnUnauthorized = (error: unknown) => {
  const { setAuthTokens } = useAuth();
  const status = (error as { response?: { status?: number } } | null)?.response
    ?.status;

  useEffect(() => {
    if (status === 401) {
      setAuthTokens?.();
    }
  }, [setAuthTokens, status]);
};
