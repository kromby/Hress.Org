# Chat page

## Intent

Move the chat from the old site to the new one, reusing the chat built for Ölrýnir and events. Today `/chat` shows the old site in a frame.

## Pages

**`/chat`: recent chats**
- One header-only `Post` per chat: title (links to the chat), "category · number of answers", and the date and author of the latest message.
- The 8 most recently used chats across all categories. 5 when the screen is too narrow for the sidebar (under 1280px).
- No paging, no search bar, no "Opna spjall" button and no message text.

**`/chat?category=<id>`: one category**
- The same posts, without the category name. All of the category's chats, most recently used first, 10 per page with "Nýrri" and "Eldri".
- No heading post. The category is highlighted in the sidebar.

**Sidebar on both**
- The 11 categories (the 9 public ones, Ölrýnir and Viðburðir) with number of chats and date of the latest message, most recently used first.

**`/chat/new`: new chat**
- Name, a category drop-down with nothing chosen at first, and "Stofna". Both fields are required. The drop-down has the 9 public categories; Ölrýnir and event chats start from a beer or an event.
- Creates an open chat and goes to it.
- Reached from "Stofna spjall" in the burger menu, the existing menu row in the database for `/chat`.

**`/chat/<id>`: one chat**
- The existing `Chat` component. Shows the newest messages, and loads older ones when scrolling up.
- Ölrýnir and event chats link to their beer or event page instead.
- Beer pages only exist for the current season, so chats about beers from earlier seasons open here, read-only. Beer and event chats are only written in on their own pages, so notifications keep working.

**`/chat?query=<text>`: search**
- Works like the search on the Hardhead and Ölrýnir pages: the burger menu's search form ("Leita") opens the current page with `?query=`. From any chat page it searches all chats.
- Finds chats by title or message text. The same posts as the front page with no heading, 10 per page, most recently used first.

## Access

- All chat pages and endpoints require login.
- Old private chats are visible, and open for writing, only to their chosen members and the person who created them. For everyone else they are missing from lists, counts, latest dates and search, and their address gives "not found".
- Ölrýnir and event chats are stored as private without members, but are open to every logged-in member.
- New private chats can't be created.

## Backend

Extends `Ez.Hress.Chat`, reading the existing tables (`adm_Component`, `scr_Text`, `adm_Access`). The access rule lives in one place and is used by every query.

- List categories.
- List chats: optional category, optional search text, page and page size.
- Create an open chat.
- Read a chat's messages in pages, and post, edit and delete messages by chat ID.

Old messages contain HTML. They are shown as plain text with line breaks, and search must not match the HTML itself.

## Approaches considered

- **Read the existing tables directly (used).** Old and new chats work at once, with nothing to keep in sync. Latest message and counts are worked out on each request.
- **A separate summary table.** Faster lists, but needs a one-time fill and must be kept correct. Not needed for about 300 chats.
- **Load everything and page in the browser.** Ruled out: paging is required in the API.

## Not included

- Creating private chats or changing their members.
- Renaming, moving or deleting chats.
- Notifications for these chats.

## Database changes, run by hand

- Point the "Stofna spjall" menu row for `/chat` to `~/chat/new`.
- Rename the category "Ölrýni" to "Ölrýnir".

## Testing

- Unit tests for the access rule (open, private as member, creator and outsider, Ölrýnir and events), paging, search and creating a chat.
- Frontend tests for the front page, category page, new chat form and menu search.

## Left to the builder

Endpoint names, how a chat finds its beer or event, and how many messages load at a time.
