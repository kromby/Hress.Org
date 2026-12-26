import axios from "axios";
import config from "react-global-configuration";

// Login through the auth service (Hress.Auth): OAuth 2.0 authorization code flow with PKCE.
const CLIENT_ID = "hress-org";
const STORAGE_PREFIX = "login:";

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...Array.from(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/[=]+$/, "");

const randomValue = () =>
  base64Url(crypto.getRandomValues(new Uint8Array(32)));

const redirectUri = () => `${window.location.origin}/login/callback`;

const authUrl = (path: string, query: Record<string, string>) =>
  `${config.get("authPath")}${path}?${new URLSearchParams(query)}`;

// Only paths on this site ("//other.site" would leave it), and not the login pages themselves.
export const localPath = (path: unknown) =>
  typeof path === "string" &&
  /^\/(?![/\\])/.test(path) &&
  !/^\/login(?![\w-])/i.test(path)
    ? path
    : "/";

/** Prepares a login and returns the address to send the browser to. */
export const createLoginUrl = async (returnPath: unknown) => {
  const state = randomValue();
  const verifier = randomValue();
  const challenge = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier)
  );
  sessionStorage.setItem(
    STORAGE_PREFIX + state,
    JSON.stringify({ verifier, returnPath: localPath(returnPath) })
  );
  return authUrl("/api/authorize", {
    response_type: "code",
    client_id: CLIENT_ID,
    redirect_uri: redirectUri(),
    state,
    code_challenge: base64Url(new Uint8Array(challenge)),
    code_challenge_method: "S256",
  });
};

/** Finishes a login from the callback's query string. Throws unless this browser tab started that login. */
export const completeLogin = async (search: string) => {
  const query = new URLSearchParams(search);
  const key = STORAGE_PREFIX + (query.get("state") ?? "");
  const stored = sessionStorage.getItem(key);
  if (!stored) throw new Error("Login was not started in this tab");
  sessionStorage.removeItem(key);

  const code = query.get("code");
  if (!code) throw new Error(`Login refused: ${query.get("error")}`);

  const { verifier, returnPath } = JSON.parse(stored);
  const response = await axios.post(
    `${config.get("authPath")}/api/token`,
    new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri(),
      client_id: CLIENT_ID,
      code_verifier: verifier,
    })
  );
  const token = response.data?.access_token;
  if (!token) throw new Error("No access token in the response");
  return { token: token as string, returnPath: localPath(returnPath) };
};

/** Ends the login on the auth service too, then returns to the front page. */
export const logoutUrl = () =>
  authUrl("/logout", {
    client_id: CLIENT_ID,
    post_logout_redirect_uri: `${window.location.origin}/`,
  });

/** Page with a button that ends the user's logins in all browsers and apps. */
export const logoutAllUrl = () =>
  authUrl("/logout-all", {
    client_id: CLIENT_ID,
    return_uri: `${window.location.origin}/profile`,
  });

export const changePasswordUrl = () =>
  authUrl("/password", {
    client_id: CLIENT_ID,
    return_uri: `${window.location.origin}/profile`,
  });
