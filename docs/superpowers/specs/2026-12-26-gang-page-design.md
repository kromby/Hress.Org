# Gang and member pages — design

## Intent

Move the member list (`hress.azurewebsites.net/Gang/`) and the member page (`Gang/Single.aspx`) from the old site to the
new one. Today `/gang` shows the old list in a frame, and links to a member's page match no route at all.

**Goals**
- Everyone in the chosen groups is visible at once, as photos, with the next birthdays at the top.
- Which groups are shown is one setting. It starts with Hressir and Vinir.
- Every member has a page, and names around the site link to it.
- Existing elements are reused: `Post`, `Author`, `useUsers` and `/api/users?role=`.

**Not in this version**
- Editing a profile, which stays on the old site.
- Search, group buttons and a sidebar.
- From the old member page: favourite drinks, body facts, quotes, and latest news, chat and albums.

**Must not happen**
- Birthdays, ages or contact details being readable without login.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **Photo wall, one post per group (chosen)** | Everyone visible, no controls | A longer page |
| Photo wall with group buttons | Shorter page | Hides most people behind a click |
| Searchable directory | Quick to find one person | Less fun, and not needed for 36 people |

For the setting:

| | Approach | Trade-off |
|---|---|---|
| **`gangGroups` in `setConfig()` in `src/index.js` (chosen)** | Sits with the site's other settings | A change needs a deploy |
| A row in `sys_Configuration` | No deploy | Needs an endpoint to reach the page, and an API restart to take effect |

For the member data:

| | Approach | Trade-off |
|---|---|---|
| **New `GET /api/users/{id}/profile` (chosen)** | Personal details are behind login from the start | One more endpoint |
| More fields on `GET /api/users/{id}` | No new endpoint | That one is open today, and is called for names all over the site |

## Design

### Addresses

- `/gang` is the list and `/gang/:id` is the member page. Both are behind `RequireLogin`.
- `/Gang/Single.aspx?id=2630` redirects to `/gang/2630`, also when the parameter is written `Id`. Without a valid id it
  goes to `/gang`.
- `/Gang/Profile/*` goes to `LegacyFrame`. The link to the old profile on `/profile` matches no route today, so this
  fixes it.
- `Author` and `AuthorOld` link to `/gang/:id` by default. Those that already link to `/hardhead/users/` stay as they are.

### List

- The document title is "Gengið | Hress.Org".
- `gangGroups` is an ordered list of role codes: `["US_L_HRESS", "US_L_FRND"]`. The page shows one post per code, in
  that order. Titles are kept in the page: Hressir, Vinir and Harðhausar.
- Adding `"US_L_HEAD"` later is the only change needed to show Harðhausar. That post would list all of them, including
  those already in another group.
- Order on the page: "Næstu afmæli", then the groups. Each group's header shows how many are in it.
- One new photo grid component is used by all the posts: square photo, username, and a line below it with the name or
  the birthday. People are sorted by username, using Icelandic order. No photo gives the usual bottle cap.
- Six photos per row on wide screens, four on medium and three on phones. Most of the photos are only 100 pixels wide,
  so bigger ones would be blurry.
- Photos link to the member page.
- Each post loads by itself. If one fails, it says so and the others still show.

### Birthdays

- The post shows one row: 6, 4 or 3 people depending on the screen, with the full date of birth, such as
  "28. desember 1978". It is hidden if there are no birthdays.
- New endpoint: `GET /api/users/birthdays?role=US_L_HRESS&role=US_L_FRND&count=6`. It returns 401 without login, and 400
  for an unknown role or a count outside 1–20.
- It returns the user fields that `/api/users` returns, plus the date of birth, soonest birthday first. The page sends
  the groups from `gangGroups`, so only people on the page appear. Nobody appears twice.
- Dates come from `upf_DateTime`, type `DATE_BIRTHDAY`, ignoring deleted rows and deleted users.
- Today's birthday counts as next. The list continues into the new year, which the old page's did not. 29 February
  counts as 28 February in other years.

### Member page

- Works for every user who isn't deleted, not only those in `gangGroups`, because names around the site link here.
  An unknown id shows a "not found" message.
- First post, titled with the username: photo, full name, age, date of birth, town (`TXT_CITY`), motto (`TXT_MOTTO`),
  about me (`TXT_DSCPRT`) and interests (`TXT_INTRST`). Empty fields are left out.
- "Samskipti": the contact details from `upf_Communication`. Email addresses become mail links. Only `http` and `https`
  addresses become web links; everything else is plain text. Hidden if there are none.
- "Myndir": the other profile photos from `upf_Image`, in the same photo grid without names. Hidden if there are none.
- Members in the Harðhaus group get a link to `/hardhead/users/:id` in the first post.
- New endpoint: `GET /api/users/{id}/profile`. It returns 401 without login and 404 for an unknown or deleted user. It
  returns the date of birth, and the page works out the age. Deleted rows are ignored. Street address is not returned.
- `GET /api/users/{id}` reads the name without checking whether there is one, so it fails for users without a name. It
  gets fixed to fall back to the username, as the list already does.

## Tests

- Birthdays: order, year change, today, 29 February, count, a person in two groups, 400 and 401.
- Profile: all fields, a user with almost none, deleted rows, a user without a name, 401 and 404.
- List: one post per configured group in the right order, a missing photo, one failing post, birthdays hidden when empty.
- Member page: empty fields left out, link types (including a `javascript:` address staying plain text), age before and
  on the birthday, the Harðhaus link, not found.
- Addresses: login required, the redirect with `id` and `Id`, the old profile link, and the default link in `Author`.

## Left to the builder

File names, exact screen widths for the grid, how the date calculation is split between SQL and C#, and how the profile
endpoint says that someone is a Harðhaus.
