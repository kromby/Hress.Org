import { EntityBase } from "../entityBase";

export interface RuleChange extends EntityBase<string> {
  typeID: number;
  typeName?: string;
  ruleCategoryID: number;
  ruleID?: number;
  ruleText?: string;
  reasoning: string;
}

/** A current rule with the changes proposed to it in the election. */
export interface RuleWithChanges extends EntityBase<number> {
  parentNumber: number;
  number: number;
  changes: RuleChange[];
}
