import {
  RuleChange,
  RuleWithChanges,
} from "../../../../types/hardhead/ruleWithChanges";
import {
  allRulesVoted,
  approveChangeVote,
  buildRuleVotePayload,
  keepCurrentVote,
} from "./ruleVotes";

const change = (id: string, ruleID: number): RuleChange => ({
  id,
  ruleID,
  typeID: 210,
  ruleCategoryID: 1,
  reasoning: "",
  inserted: "2026-11-01T00:00:00",
  insertedString: "",
  insertedBy: 1,
});

const rule = (id: number, changeIDs: string[]): RuleWithChanges => ({
  id,
  name: `Grein ${id}`,
  parentNumber: 1,
  number: id,
  changes: changeIDs.map((c) => change(c, id)),
  inserted: "2020-01-01T00:00:00",
  insertedString: "",
  insertedBy: 1,
});

describe("ruleVotes", () => {
  const rules = [rule(1, ["a", "b"]), rule(2, ["c"])];

  it("keeps the current rule by voting -1 on its first change", () => {
    expect(keepCurrentVote(rules[0])).toEqual({ changeID: "a", value: -1 });
  });

  it("allows saving only when every rule has a vote", () => {
    expect(allRulesVoted(rules, {})).toBe(false);
    expect(allRulesVoted(rules, { 1: approveChangeVote("b") })).toBe(false);
    expect(
      allRulesVoted(rules, {
        1: approveChangeVote("b"),
        2: keepCurrentVote(rules[1]),
      })
    ).toBe(true);
  });

  it("does not allow saving when there are no rules", () => {
    expect(allRulesVoted([], {})).toBe(false);
  });

  it("builds the vote body in rule order", () => {
    const payload = buildRuleVotePayload(rules, {
      2: keepCurrentVote(rules[1]),
      1: approveChangeVote("b"),
    });

    expect(payload).toEqual([
      { ID: "b", Value: 1, RuleID: 1 },
      { ID: "c", Value: -1, RuleID: 2 },
    ]);
  });
});
