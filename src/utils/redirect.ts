// In its own file so tests can replace it: jsdom can't navigate.
export const redirect = (url: string) => window.location.assign(url);
