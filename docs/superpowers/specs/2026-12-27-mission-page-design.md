# Mission ÁTVR page — design

## Intent

Move Mission ÁTVR (`hress.azurewebsites.net/Mission/`), the record of 45 visits to the state liquor stores, to the new
site. Today `/mission` shows the old page in a frame.

**Goals**
- Everything on the old main column can be read on the new site: the story, the visits, ratings, comments and photos.
- Old links to a visit still work.

**Not in this version**
- The sidebar ("Top 10 Missionferðir").
- Adding ratings or comments, or changing anything. Existing ratings are shown: the average in the table and on each
  visit, and each person's own rating beside their comment.
- Moving the photo files.

**Must not happen**
- The visits being readable without login.

## Constraints

- Builds on PR #875, which makes the whole site and API require login. The routes and endpoints here therefore have no
  login code of their own, and this must not be released before #875.

## Approaches

| | Approach | Trade-off |
|---|---|---|
| **Read-only API endpoints on the existing database (chosen)** | Current usernames, and the content stays behind login | Needs API work |
| Copy the visits into the frontend | No API work | Names and comments end up in public code, and usernames go stale |

## Design

### Addresses

- `/mission` is the list and `/mission/:id` is one visit, where the ID is the event ID, as on the old site.
- `/mission/?Id=4821` and `/mission/default.aspx?Id=4821` redirect to `/mission/4821`, also when written `id`. Without a
  valid ID they go to `/mission`.

### List

- The document title is "Mission ÁTVR | Hress.Org".
- First the story, copied word for word from the old page into the frontend.
- Then "Síðasta mission": the visit with the highest number, shown in full.
- Then "Önnur mission": a table of the other visits with number, Vínbúð, Dagsetning, Athugasemdir (count) and Einkunn.
  The shop name links to the visit.
- The table starts with the highest number first. Clicking a column header sorts by it, and clicking again reverses it.
  Shop names use Icelandic order. The default is not the date, because some dates look wrong: visit 1 is dated 2002 and
  visit 3 is dated 2000. Dates are shown as they are stored.

### One visit

- Title such as "45. Skeifan", the date, stars out of 10, the description, "Mættir" with names linking to `/gang/:id`,
  the photos, and the comments with name, date and that person's rating.
- Empty parts are left out. A comment from someone who gave no rating shows no stars.
- Photos open in full size. An unknown ID shows a "not found" message.
- `/mission/:id` shows only the visit, with a link back to the list.

### API

- `GET /api/missions` returns all visits with number, shop, date, comment count and average rating.
- `GET /api/missions/{id}` returns one visit in full, and 404 for an unknown ID or an event that isn't a mission.
- Both go in `Ez.Hress.MajorEvents`, next to the dinner parties.
- Visits are `rep_Event` rows of type `REP_ATVR`. Shop is `TXT_LOCATION`, description `TXT_DSCPRT`, comments
  `TXT_COMMENT` (without a parent), ratings `REP_C_RTNG` in `rep_Count`, attendees `rep_User` and photos `rep_Image`.
- The average is rounded to a whole star, as on the old page.

### Photos

They go through `/api/images/{id}/content`. The API fetches those stored with a `~/images/atvr/` path from the old site,
so they disappear if it is shut down before the files are moved.

## Tests

- API: list and single visit, average rating, a visit without comments, a comment without a rating, unknown ID, and an
  event of another type.
- Pages: latest visit and table, sorting both ways, empty parts left out, not found, and a failed request.
- Addresses: the redirects with `id` and `Id`, and without a valid ID.

## Left to the builder

File names, table layout on phones, and whether existing texts contain HTML that has to be sanitized. The menu entry is a
database row; if it is marked as legacy, the page opens in a new tab until that is changed.
