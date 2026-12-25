// Longer than log out waits before it leaves the site (3 seconds in the menu).
const LOGOUT_MS = 5000;
let logoutStarted = -Infinity;

/** Leaves the site, without keeping the current page in the browser history. */
export const redirect = (url: string) => window.location.replace(url);

/**
 * Call when log out starts. Pages that require login start a new login as soon as the token is gone.
 * That would cancel the log-out and go straight back in.
 */
export const holdLogins = () => {
  logoutStarted = Date.now();
};

/** Leaves for the login page, unless the user is logging out. */
export const redirectToLogin = (url: string) => {
  if (Date.now() - logoutStarted > LOGOUT_MS) redirect(url);
};
