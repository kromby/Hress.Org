import { ChatMessage } from "../../types/chat";
import { continuesPrevious } from "./chat";

describe("continuesPrevious", () => {
  const first: ChatMessage = {
    id: 1,
    userID: 7,
    username: "kromby",
    text: "a",
    created: "2026-11-04T20:15:00Z",
  };
  const next = (changes: Partial<ChatMessage>): ChatMessage => ({
    ...first,
    id: 2,
    ...changes,
  });

  it.each([
    ["the first message starts a group", undefined, next({}), false],
    [
      "the same member 9 minutes later joins it",
      first,
      next({ created: "2026-11-04T20:24:00Z" }),
      true,
    ],
    [
      "the same member 10 minutes later starts a new one",
      first,
      next({ created: "2026-11-04T20:25:00Z" }),
      false,
    ],
    [
      "another member a minute later starts a new one",
      first,
      next({ userID: 8, created: "2026-11-04T20:16:00Z" }),
      false,
    ],
  ])("%s", (_, previous, message, expected) => {
    expect(continuesPrevious(message, previous)).toBe(expected);
  });
});
