# Hardhead election dates

**Why:** the voting banner was switched on and off by editing code each year, and nothing stopped voting after the election ended.

**Config** (`sys_Configuration`, read at API startup, so restart the API after changing a row):

| ConfigKey | ConfigValue |
|---|---|
| `Hress.Monthly.REP_HEAD.ElectionStart` | `yyyy-MM-dd` or `yyyy-MM-dd HH:mm` |
| `Hress.Monthly.REP_HEAD.ElectionEnd` | same; without a time the whole day is included |

Times are Icelandic (UTC).

**Behaviour**
- `GET /api/elections/{id}` returns `start`, `end` (the moment voting closes) and `isOpen`. Requires login.
- The banner shows to logged-in users while `isOpen`; its year comes from `start`.
- After the end, voter access and vote both return 403 and the page shows "Kosningu lokið".
- Before the start only the banner is hidden.
- Missing or invalid dates: banner hidden and an error logged. Without a valid end, voting is not blocked.

**Approaches**
- Picked: dates enforced in `HardheadElectionInteractor`, with a small status endpoint for the banner.
- Rejected: checking only in the browser (votes could still be posted).
- Rejected: using voter access for the banner (would hide it from people who have finished).
