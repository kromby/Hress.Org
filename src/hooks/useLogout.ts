import { useRef } from "react";
import { useAuth } from "../context/auth";
import { disablePush } from "../pages/notifications/push";
import { holdLogins, redirect } from "../utils/redirect";

/** Logs out of this site, then goes to a page on the auth service that ends the login there too. */
export const useLogout = () => {
  const { authTokens, setAuthTokens } = useAuth();
  const loggingOut = useRef(false);

  return async (authServicePage: string) => {
    if (loggingOut.current) return;
    loggingOut.current = true;
    holdLogins();
    // Turn push off while the token is still valid, but never block sign-out on it.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(resolve, 3000);
    });
    await Promise.race([
      disablePush(authTokens.token).catch(() => undefined),
      timeout,
    ]);
    clearTimeout(timer);
    // Again: the wait takes longer than planned if the phone goes to sleep.
    holdLogins();
    setAuthTokens();
    loggingOut.current = false;
    redirect(authServicePage);
  };
};
