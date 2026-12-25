// In its own file so tests can replace it: jsdom can't navigate.
// Replaces the current page in the history. Otherwise Back would return to /login, which sends the browser away again.
export const redirect = (url: string) => window.location.replace(url);
