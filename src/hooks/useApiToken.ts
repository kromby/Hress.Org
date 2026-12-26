import { useLayoutEffect, useRef } from "react";
import axios from "axios";
import config from "react-global-configuration";

const HEADER = "X-Custom-Authorization";

// Compares whole origins: "https://hress.org.example.com" also starts with "https://hress.org".
const isOurApi = (url = "") => {
  try {
    const page = window.location.origin;
    return (
      new URL(url, page).origin === new URL(config.get("apiPath"), page).origin
    );
  } catch {
    return false;
  }
};

/** Sends the token with every request to our own API, and with no others. */
export const useApiToken = (token: string | undefined) => {
  const current = useRef(token);

  // Layout effects: run before the pages' own effects send their first requests.
  useLayoutEffect(() => {
    current.current = token;
  }, [token]);

  useLayoutEffect(() => {
    const id = axios.interceptors.request.use((request) => {
      if (
        current.current &&
        !request.headers.has(HEADER) &&
        isOurApi(axios.getUri(request))
      ) {
        request.headers.set(HEADER, `token ${current.current}`);
      }
      return request;
    });
    return () => axios.interceptors.request.eject(id);
  }, []);
};
