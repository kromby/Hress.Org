import { RuleWithChanges } from "../../../../types/hardhead/ruleWithChanges";

/** Value sent for a vote: 1 approves a proposed change, -1 keeps the current rule. */
export type RuleVoteValue = 1 | -1;

export interface RuleVote {
  changeID: string;
  value: RuleVoteValue;
}

/** Votes keyed by rule ID. */
export type RuleVotes = Record<number, RuleVote>;

/** Body item for POST /api/elections/{id}/vote. */
export interface RuleVotePayload {
  ID: string;
  Value: RuleVoteValue;
  RuleID: number;
}

/**
 * The vote for keeping a rule as it is. The election stores it against the rule's
 * first proposed change, with value -1.
 */
export const keepCurrentVote = (rule: RuleWithChanges): RuleVote => ({
  changeID: rule.changes[0].id,
  value: -1,
});

export const approveChangeVote = (changeID: string): RuleVote => ({
  changeID,
  value: 1,
});

export const allRulesVoted = (
  rules: RuleWithChanges[],
  votes: RuleVotes
): boolean => rules.length > 0 && rules.every((rule) => votes[rule.id]);

export const buildRuleVotePayload = (
  rules: RuleWithChanges[],
  votes: RuleVotes
): RuleVotePayload[] =>
  rules
    .filter((rule) => votes[rule.id])
    .map((rule) => ({
      ID: votes[rule.id].changeID,
      Value: votes[rule.id].value,
      RuleID: rule.id,
    }));
