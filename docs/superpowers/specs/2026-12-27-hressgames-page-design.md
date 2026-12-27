# Hressleikinn pages — design

## Intent

Move Hressleikinn (`hress.azurewebsites.net/HressGames/`), the record of the yearly games from 2002 to 2010, to the new
site. Today `/hressgames` shows the old page in a frame. The pages are read-only.

**Goals**
- `/hressgames` opens the newest Hressleikur.
- Every year and every challenge can be read on the new site, and old links still work.

**Not in this version**
- Adding or changing anything.
- Moving the banner files.

## Approach

Read-only API endpoints on the existing database, as for Mission ÁTVR. Copying the content into the frontend would put
names in public code. Everything is behind login, because the whole site and API are (#875).

## Design

### Addresses

- `/hressgames` is the newest year, `/hressgames/:id` is one year and `/hressgames/challenges/:id` is one challenge. The
  ID is the event ID, as on the old site.
- `/HressGames/?Id=5138`, `/HressGames/Default.aspx?Id=5138` and `/HressGames/Challenge.aspx?Id=4798` redirect to these,
  also when written `id`. Without a valid ID they go to `/hressgames`.

### Pages

- A year: banner, location, number of guests, weather, the story, and the first photos of each linked album. Empty parts
  are left out.
- A challenge: description, rules, and a table of the winners with the newest year first. The names link to `/gang/:id`.
- The sidebar lists all years and challenges, on all of these pages.
- The texts are HTML in the database, and are sanitized before they are shown.

### API

In `Ez.Hress.MajorEvents`: `GET /api/hressgames`, `/api/hressgames/{id}`, `/api/hressgames/challenges` and
`/api/hressgames/challenges/{id}`. Unknown IDs, and events of another type, give 404.

- A year is a `rep_Event` of type `REP_HRSL`, where the number is the year. An album link is a `TXT_ALBUMLINK` text with
  the album's ID.
- A winner is a `rep_User` row on the challenge. Its group is the Hressleikur.
- The type code of the challenges is not in the old code, because it was a sidebar setting in the database. The type is
  therefore read from a known challenge, Bjórþol (4798).
- Results keep two decimals, because times are stored as minutes and seconds: 6,30 mín. is six and a half minutes.

### Banners

They are files on the old site (`/Images/H2010.jpg`) and are linked from there. They disappear if it is shut down before
they are moved. They were not added to the repository, because it is public and some of them show people's faces.
