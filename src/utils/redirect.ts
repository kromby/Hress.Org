const PAUSE_MS = 2000;
let lastRedirect = -Infinity;

/**
 * Leaves the site, without keeping the current page in the browser history.
 * The first redirect wins: logging out on a page that requires login also starts a new login,
 * which would cancel the log-out and go straight back in.
 */
export const redirect = (url: string) => {
  if (Date.now() - lastRedirect < PAUSE_MS) return;
  lastRedirect = Date.now();
  window.location.replace(url);
};
