# Login required everywhere — design

## Intent

Hress.Org becomes members only. No page can be seen, and no data read from the API, without being logged in.

**Goals**
- Every page except the login pages asks for login, then returns the user to the page they wanted.
- Every API endpoint returns 401 without a valid token, unless it is on a short list of exceptions.
- New pages and endpoints are locked without anyone having to remember it.

**Not in this version**
- Images and videos (v2). Their content stays readable by anyone who has or guesses the address.
- The old site (`hress.azurewebsites.net`), and `api.hress.org`, which is another project.
- Removing the login checks already inside endpoints and pages. Many are needed for the user's ID; the rest are a
  separate cleanup.

**Must not happen**
- The token being sent to anyone but our own API.
- Users going around in circles between Hress.Org and the auth service.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | One check in front of the API, one place that adds the token, one login check around the app | A mistake affects the whole site, so it needs good tests. New code is locked by default. |
| B | A check in each open endpoint, a token in each call, `RequireLogin` on each route | Simple steps, but a large diff, and a forgotten check is a public endpoint. |

Locking only the pages was ruled out: the data could still be read straight from the API.

## Design

### API

- Middleware in `Ez.Hress.FunctionsApi`, registered in `Program.cs`, runs before every HTTP function. It validates the
  token with the existing `AuthenticationUtil` / `AuthenticationInteractor` and returns 401 without calling the function
  if it is missing or invalid.
- Exceptions are listed by function name in one place: `imagesContent` and `videosContent`. Uploading images still
  requires login.
- The `rss` function and `_http/rss.rest` are removed.

### Requests from the web

- One axios request interceptor, installed at startup, adds `X-Custom-Authorization: token <jwt>` to requests to our own
  API (`apiPath`). It matches the exact origin, never just the start of the address, and leaves a header alone that the
  caller has set. OMDb, the auth service and the poster upload service (`imagePath`) never get the token from it.
- The API check marks its 401 with `login_required`. The existing `useLoginEnded` drops the token on that, as it does on
  `login_ended`, which makes the login check send the user to login. Other 401s don't log anyone out: some endpoints use
  them for "not allowed". A late answer to an old request can't end a new login.
- The existing headers in individual calls stay as they are.

### Pages

- One login check in `App.js` wraps the header, pages, sidebar and menu. Logged-out users see none of them, and no
  requests are made on their behalf.
- Open without login: `/login`, `/login/magic` and `/login/callback`.
- The return path includes the query string, so links such as `?legacy=true` survive login.
- The `/rss` route is removed. Other old-site pages in frames keep working for logged-in users.

### What users will notice

- Logged-out visitors go straight to the login page of the auth service. There is no welcome page.
- Logging out ends on that login page too, because the front page is no longer open.
- Links from notifications work as before, with a login first if needed.

## Tests

- API: no token, a bad token and a valid token; both exceptions stay open. A test goes through all functions and fails
  if the list of exceptions contains anything but those two.
- Requests: the token goes to our API and not to OMDb, the auth service or a lookalike address; a 401 logs out, but not
  for an old token.
- Pages: a logged-out user is sent to login from an ordinary page and from an unknown address, and returns to the same
  address with its query string; the three login pages stay open; logging out doesn't start a new login.
- By hand before release: log in, open each main section, log out.

## Release

Pages and API go out together. Tabs left open from before the release get errors on pages that don't send the token yet,
until they are reloaded.

## Left to the builder

File names, how the interceptors get hold of the current token, and how the login check is split into components.
