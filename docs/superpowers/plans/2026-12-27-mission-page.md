# Mission ÁTVR Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the Mission ÁTVR visits, with ratings, comments and photos, read-only on the new site.

**Architecture:** Two GET endpoints in `Ez.Hress.MajorEvents` read the existing `rep_*` tables. The React pages `/mission` and `/mission/:id` use them through React Query, and share one component that shows a visit.

**Tech Stack:** .NET 10 isolated Azure Functions, Microsoft.Data.SqlClient, xUnit + Moq; React 19, TypeScript, TanStack Query v5, axios, Jest.

**Spec:** `docs/superpowers/specs/2026-12-27-mission-page-design.md`

## Global Constraints

- Starts only when PR #875 is in `main` and this branch is updated from it. No login code in the routes, hooks or functions.
- Read-only: only `SELECT` and GET. No sidebar.
- All visible text is Icelandic. Stars are out of 10.
- Dates are shown as stored, in the form "6. júní 2009".
- The API leaves out properties with default values (`DefaultValueHandling.Ignore`), so a count or rating of 0 is missing from the JSON.
- Photos use `/api/images/{id}/content`.
- Commits go through the `commit-and-push` skill, with a message in the repo's style, such as `feat(mission): ...`.

## Review Focus

- A visit with no ratings: no stars in the table or on the visit, and no "NaN" (Task 1, Task 3).
- A visit without a shop name: the title is only "12." and the table still has a link to it (Task 3).
- The latest visit fails to load: the story and the table still show (Task 4).
- An ID that isn't a number, such as `/mission/abc`: "not found", and no request is sent (Task 3).
- Comment text containing markup: shown as plain text, never run as HTML (Task 3).

---

### Task 1: Entities, interactor and data access

**Files:**
- Create: `api/Ez.Hress.MajorEvents/Entities/Mission.cs`, `MissionDetails.cs`, `MissionComment.cs`
- Create: `api/Ez.Hress.MajorEvents/UseCases/IMissionDataAccess.cs`, `MissionInteractor.cs`
- Create: `api/Ez.Hress.MajorEvents/DataAccess/MissionSqlAccess.cs`
- Test: `api/Ez.Hress.UnitTest/MajorEvents/MissionInteractorTests.cs`

**Interfaces — produces:**

```csharp
public class Mission : EntityBase<int>          // Description comes from EntityBase, null in the list
{
    public int Number { get; set; }
    public string? Location { get; set; }
    public DateTime Date { get; set; }
    public string DateString { get; }           // "d. MMMM yyyy", is-IS
    public int CommentCount { get; set; }
    public int AverageRating { get; set; }      // 0 when there are no ratings
}
public class MissionDetails                      // the visit is nested, so nothing has to be copied
{
    public required Mission Mission { get; init; }
    public required IList<UserBasicEntity> Attendees { get; init; }
    public required IList<HrefEntity> Photos { get; init; }
    public required IList<MissionComment> Comments { get; init; }
}
public class MissionComment
{
    public int ID { get; set; }
    public required UserBasicEntity User { get; init; }
    public required string Text { get; init; }
    public DateTime Date { get; set; }
    public string DateString { get; }            // same format
    public int Rating { get; set; }              // that person's rating, 0 when none
}
public interface IMissionDataAccess
{
    Task<IList<Mission>> GetAllAsync();
    Task<Mission?> GetByIdAsync(int id);
    Task<IList<UserBasicEntity>> GetAttendeesAsync(int id);
    Task<IList<int>> GetPhotoIdsAsync(int id);
    Task<IList<MissionComment>> GetCommentsAsync(int id);      // Rating not filled in
    Task<IDictionary<int, int>> GetRatingsAsync(int id);       // user ID -> rating
}
public class MissionInteractor(IMissionDataAccess, ILogger<MissionInteractor>)
{
    public Task<IList<Mission>> GetMissionsAsync();            // highest number first
    public Task<MissionDetails?> GetMissionAsync(int id);      // null when not found
}
```

- [ ] **Step 1: Write the failing tests** with a mocked `IMissionDataAccess`:
  - `GetMissions_OrdersByNumberDescending`: numbers 1, 45, 3 → `[45, 3, 1]`.
  - `GetMission_UnknownId_ReturnsNull`: `GetByIdAsync` returns null → null, and no other data access method is called.
  - `GetMission_FillsInCommenterRating`: ratings `{2630: 6}`, comments by 2630 and 2627 → `Rating` 6 and 0.
  - `GetMission_BuildsPhotoLinks`: photo ID 5 → `Href == "/api/images/5/content"`, `ID == 5`.
  - `GetMission_NoCommentsPhotosOrAttendees_ReturnsEmptyLists`.
  - `Mission_DateString_IsIcelandic`: 2009-06-06 → `"6. júní 2009"`.
- [ ] **Step 2: Run and see them fail to compile**

  Run: `cd api && dotnet test Ez.Hress.UnitTest --filter "FullyQualifiedName~MissionInteractorTests"`
- [ ] **Step 3: Implement the entities, interface and interactor.** Log as `[{Class}.{Method}]`.
- [ ] **Step 4: Run the tests again.** Expected: 6 pass.
- [ ] **Step 5: Implement `MissionSqlAccess(DbConnectionInfo, ILogger<MissionSqlAccess>)`** with `Microsoft.Data.SqlClient` and `@id` parameters. Types are matched by `RTRIM(gen_Type.Shortcode)`:

  | Data | Source |
  |---|---|
  | Visit | `rep_Event`, type `REP_ATVR`, in both `GetAllAsync` and `GetByIdAsync` |
  | Shop, description | First `rep_Text` by `Inserted`, `ParentId IS NULL`, types `TXT_LOCATION`, `TXT_DSCPRT` |
  | Comments | `rep_Text`, `TXT_COMMENT`, `ParentId IS NULL`, ordered by `Inserted, Id`; user is `InsertedBy` |
  | Average | `AVG(CAST([Count] AS float))` from `rep_Count`, type `REP_C_RTNG`; `Convert.ToInt32`, 0 when null |
  | Rating per user | The first `rep_Count` row by `Inserted` for each `InsertedBy`, type `REP_C_RTNG` |
  | Attendees | `rep_User` joined to `adm_User`, one row per user, ordered by user ID |
  | Photos | `rep_Image.ImageId`, `Deleted IS NULL`, ordered by `Id` |

  Use `OUTER APPLY (SELECT TOP 1 …)` for texts, so that a visit never appears twice. `GetAllAsync` is one query. Users get ID, username and profile photo (`upf_Image`, type 14, not deleted).
- [ ] **Step 6: Build and commit.** Run: `cd api && dotnet build Ez.Hress.FunctionsApi.sln`. Expected: 0 errors.

### Task 2: API endpoints

**Files:**
- Create: `api/Ez.Hress.FunctionsApi/Missions/MissionFunctions.cs`, `_http/missions.rest`
- Modify: `api/Ez.Hress.FunctionsApi/Program.cs` (next to the `DinnerPartyInteractor` registration)
- Test: `api/Ez.Hress.UnitTest/MajorEvents/MissionFunctionsTests.cs`

**Interfaces:**
- Consumes: `MissionInteractor`, `IMissionDataAccess` from Task 1.
- Produces: `GET /api/missions` (function `missions`, method `RunMissionsAsync(HttpRequest)`) and `GET /api/missions/{id:int}` (function `mission`, method `RunMissionAsync(HttpRequest, int id)`). JSON is camelCase.

- [ ] **Step 1: Write the failing tests:**
  - `Missions_ReturnsAll`: `OkObjectResult` with the list.
  - `Mission_ReturnsDetails`: `OkObjectResult` with `MissionDetails`.
  - `Mission_Unknown_Returns404`: `NotFoundResult`. This also covers events of another type, which the data access doesn't return.
- [ ] **Step 2: Run and see them fail.** Run: `cd api && dotnet test Ez.Hress.UnitTest --filter "FullyQualifiedName~MissionFunctionsTests"`
- [ ] **Step 3: Implement the functions and register** `IMissionDataAccess`/`MissionSqlAccess` and `MissionInteractor` as singletons. Don't add them to `LoginRequiredMiddleware.OpenFunctions`. Add both requests to `_http/missions.rest`, in the style of `_http/dinnerParties.rest`.
- [ ] **Step 4: Run both Mission test classes again.** Expected: 9 pass.
- [ ] **Step 5: Commit.**

### Task 3: Single visit page

**Files:**
- Create: `src/types/mission.ts`, `src/hooks/useMissions.ts`
- Create in `src/pages/mission/`: `missionRating.tsx`, `missionPost.tsx`, `singleMission.tsx`, `mission.css`
- Modify: `src/components/photoGrid/photoGrid.tsx`
- Test: `src/pages/mission/singleMission.test.tsx`

**Interfaces — produces:**

```ts
export interface Mission {
  id: number; number: number; location?: string; description?: string;
  date: string; dateString: string; commentCount?: number; averageRating?: number;
}
export interface MissionComment {
  id: number; user: UserBasicEntity; text: string; dateString: string; rating?: number;
}
export interface MissionDetails {
  mission: Mission; attendees: UserBasicEntity[]; photos: HrefEntity[]; comments: MissionComment[];
}
export const missionTitle: (mission: Mission) => string;   // "45. Skeifan", or "45." without a shop
export const useMissions: () => UseQueryResult<Mission[]>;
export const useMission: (id: number | undefined) => UseQueryResult<MissionDetails>; // off without an integer ID
<MissionRating rating={number | undefined} />              // nothing for 0 or undefined
<MissionPost details={MissionDetails} />
<SingleMission />
```

`PhotoGridItem` gets `href?: string`: a plain link that opens in a new tab with `rel="noopener noreferrer"`. `to` wins if both are given.

- [ ] **Step 1: Write the failing tests.** Mock axios and the config as in `src/pages/gang/member.test.tsx`:
  - Full visit: heading "45. Skeifan", "6. júní 2009", the description, an image role named "Einkunn: 6 af 10", attendee "Kromby" linking to `/gang/2630`, and `document.title` "45. Skeifan | Hress.Org".
  - Comment: name linking to `/gang/:id`, date, text, and its own "Einkunn: 6 af 10". A comment without a rating has no stars.
  - Photo: links to `/api/images/5/content` with `target="_blank"`.
  - Sparse visit (no description, attendees, photos, comments or rating): none of "Mættir", "Myndir", "Athugasemdir" or stars.
  - No shop: heading "12.".
  - Comment text `<b>x</b>` is shown literally.
  - 404: "Þetta mission fannst ekki." Other error: "Ekki tókst að sækja síðuna."
  - `/mission/abc`: "Þetta mission fannst ekki.", and `axios.get` is not called.
  - Link "Öll mission" goes to `/mission`.
- [ ] **Step 2: Run and see them fail.** Run: `npm test -- --watchAll=false --testPathPattern=src/pages/mission`
- [ ] **Step 3: Implement.** `MissionRating` wraps the read-only `StarRating` (10 stars, 14px) in a `role="img"` span, as `MyStars` does in `BeerPost.tsx`. `MissionPost` uses `Post`, `PhotoGrid` and `white-space: pre-line` for texts. Hooks use `retry: false` and don't set a token header, since #875 adds it.
- [ ] **Step 4: Run again, including `src/components/photoGrid` and `src/pages/gang`.** Expected: all pass.
- [ ] **Step 5: Commit.**

### Task 4: List page, addresses and old links

**Files:**
- Create in `src/pages/mission/`: `index.tsx`, `missionTable.tsx`, `sortMissions.ts`, `story.ts`, `routes.tsx`
- Modify: `src/pages/App.js` (replace the `mission` `LegacyFrame` route with `{missionRoutes}`)
- Test in `src/pages/mission/`: `index.test.tsx`, `sortMissions.test.ts`, `routes.test.tsx`

**Interfaces:**
- Consumes: everything Task 3 produces, and `compareIcelandic(a, b)` from `src/pages/gang/utils/icelandicOrder.ts`.
- Produces:

```ts
export type SortKey = "number" | "location" | "date" | "commentCount" | "averageRating";
export const sortMissions: (missions: Mission[], key: SortKey, ascending: boolean) => Mission[]; // a new array
export const missionRoutes: JSX.Element;
```

- [ ] **Step 1: Write the failing tests:**
  - `sortMissions`: each key both ways; "Akureyri", "Þórshöfn", "Ísafjörður" ascending gives Akureyri, Ísafjörður, Þórshöfn; a missing count or rating is 0; ties put the highest number first in both directions; the input array is unchanged.
  - List: title "Mission ÁTVR | Hress.Org"; the story; "Síðasta mission" shows visit 45 in full; "Önnur mission" has the other visits and not 45, highest number first; shop names link to `/mission/:id`.
  - Sorting: headers "Nr.", "Vínbúð", "Dagsetning", "Athugasemdir" and "Einkunn" are buttons. The first click sorts "Vínbúð" ascending and the others descending; a second click reverses. "Nr." is already descending, so its first click gives ascending. `aria-sort` follows.
  - A visit without a shop links with the text "Óþekkt".
  - Request for the latest visit fails: story and table still show, with "Ekki tókst að sækja síðasta mission."
  - Request for the list fails: the story and "Ekki tókst að sækja listann."
  - Addresses: `/mission` and `/Mission/` give the list, `/mission/4821` the visit. `/Mission/?Id=4821`, `/mission?id=4821` and `/Mission/Default.aspx?Id=4821` go to `/mission/4821`. `/Mission/Default.aspx` and `?Id=abc` go to `/mission`.
- [ ] **Step 2: Run and see them fail** with the command from Task 3.
- [ ] **Step 3: Implement.** The table sits in the existing `table-wrapper`, so it scrolls on phones. `story.ts` exports `MISSION_STORY`, word for word, including the original spelling:

```text
15. september síðastliðin hófu þrír ungir piltar pílagrímsferð. Ferðin felst í því að heimsækja öll ríki landsins áður en sala áfengis verður gefin frjáls(eða alla vega frjálsari). Fyrsta ríkið sem við heimsóttum var í okkar heimabæ Hafnarfirðir. Hér á síðunni munum við birta myndir af okkur á hverjum stað og stutta umsögn um hvert ríki fyrir sig. Við síðustu athugun voru 9 ríki á stór - Hafnarfjarðarsvæðinu og 26 á landsbyggðinni. Áætlunin er að klára stór - Hafnarfjarðarsvæðið fyrst og byrja síðan á landsbyggðinni í vor. Þá tökum við fyrst Keflavík, Grindavík og önnur ríki sem eru stutt frá stór - Hafnarfjarðarsvæðinu og síðan næsta sumar ætlum við að keyra hringinn í kringum landið og fara í ríkinn eitt af öðru. Stjörnugjöf er á bilinu 1-10. 1 stjarna er fyrir það að selja alkóhól og svo bættast við stjörnur fyrir úrval, útlit, staðsetningu, viðmót starfsfólks og fleira.
```

- [ ] **Step 4: Run again.** Expected: all pass.
- [ ] **Step 5: Commit.**

### Task 5: Check the whole thing

- [ ] **Step 1: Run at the same time:** `cd api && dotnet test Ez.Hress.FunctionsApi.sln`, `npm test -- --watchAll=false` and `npm run dbuild`. Compare any failure with `main` before calling it unrelated.
- [ ] **Step 2: Run the API and site locally** and compare visits 45, 38, 37, 10 and 1 with the old site, one page at a time, because the old site stops responding under parallel requests. Expected: 45 visits, and the same ratings, comments and attendees.
- [ ] **Step 3: Check the data with `SELECT` only:** any `<` in the mission texts, and how `/mission` is marked in the menu table (`IsLegacy`). Report both to the user. Change no rows.
- [ ] **Step 4: Open every photo type once,** including `hfn.bmp` on visit 1, both in the grid and in full size.
- [ ] **Step 5: Look at both pages at desktop and phone width.**
