import { Post } from "../../../../components";
import { RuleWithChanges } from "../../../../types/hardhead/ruleWithChanges";
import { approveChangeVote, keepCurrentVote, RuleVote } from "./ruleVotes";

interface RuleChangesProps {
  rule: RuleWithChanges;
  vote?: RuleVote;
  onVote: (ruleID: number, vote: RuleVote) => void;
}

const RuleChanges = ({ rule, vote, onVote }: RuleChangesProps) => {
  const groupName = `rule_${rule.id}`;
  const keepCurrentID = `${groupName}_current`;

  return (
    <Post
      id={rule.id}
      title={`${rule.parentNumber}. kafli ${rule.number}. grein`}
      description="Reglubreytingar"
      date={rule.inserted}
      dateFormatted={new Date(rule.inserted).getFullYear()}
      body={
        <section>
          <div>
            <input
              type="radio"
              id={keepCurrentID}
              name={groupName}
              checked={vote?.value === -1}
              onChange={() => onVote(rule.id, keepCurrentVote(rule))}
            />
            <label htmlFor={keepCurrentID}>
              <u>Núverandi</u> {rule.name}
            </label>
          </div>
          {rule.changes.map((change) => {
            const changeInputID = `${groupName}_${change.id}`;
            return (
              <div key={change.id}>
                <input
                  type="radio"
                  id={changeInputID}
                  name={groupName}
                  checked={vote?.value === 1 && vote.changeID === change.id}
                  onChange={() => onVote(rule.id, approveChangeVote(change.id))}
                />
                <label htmlFor={changeInputID}>
                  <u>
                    {change.typeName}
                    {change.ruleText ? ":" : ""}
                  </u>{" "}
                  {change.ruleText}
                  <br />
                  <i>
                    {change.reasoning ? <u>Rökstuðningur:</u> : null}{" "}
                    {change.reasoning}
                  </i>
                </label>
              </div>
            );
          })}
        </section>
      }
    />
  );
};

export default RuleChanges;
