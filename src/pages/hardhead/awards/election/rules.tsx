import { useState } from "react";
import config from "react-global-configuration";
import axios from "axios";
import { Post } from "../../../../components";
import { useAuth } from "../../../../context/auth";
import { useRulesWithChanges } from "../../../../hooks/hardhead/useRulesWithChanges";
import { ElectionModuleProps } from ".";
import RuleChanges from "./rulechanges";
import {
  allRulesVoted,
  buildRuleVotePayload,
  RuleVote,
  RuleVotes,
} from "./ruleVotes";
import { isElectionClosed } from "./electionClosed";

const Rules = ({ ID, Name, onSubmit }: ElectionModuleProps) => {
  const { authTokens } = useAuth();
  const { rules, loading, error } = useRulesWithChanges();
  const [votes, setVotes] = useState<RuleVotes>({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const handleVote = (ruleID: number, vote: RuleVote) => {
    setVotes((current) => ({ ...current, [ruleID]: vote }));
  };

  const handleSubmit = async (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    if (!rules) {
      return;
    }
    if (authTokens === undefined) {
      setSubmitError("Þú þarf að skrá þig inn");
      return;
    }

    setSaving(true);
    setSubmitError("");
    try {
      const url = `${config.get("apiPath")}/api/elections/${ID}/vote`;
      await axios.post(url, buildRuleVotePayload(rules, votes), {
        headers: { "X-Custom-Authorization": `token ${authTokens.token}` },
      });
    } catch (e) {
      console.error("[Rules] Error saving vote", e);
      if (isElectionClosed(e)) {
        // Moves on to the page saying the election is over.
        onSubmit();
        return;
      }
      setSubmitError(`Villa við að vista atkvæði: ${e}`);
      setSaving(false);
      return;
    }

    setSaving(false);
    onSubmit();
  };

  if (loading) {
    return <Post title="Hleð reglubreytingum..." />;
  }

  if (error) {
    return <Post title="Villa við að sækja reglubreytingar" />;
  }

  const ruleList = rules ?? [];
  const savingAllowed = !saving && allRulesVoted(ruleList, votes);

  return (
    <div>
      {ruleList.length > 0 ? (
        ruleList.map((rule) => (
          <RuleChanges
            key={rule.id}
            rule={rule}
            vote={votes[rule.id]}
            onVote={handleVote}
          />
        ))
      ) : (
        <Post title="Engar reglubreytingar" />
      )}

      {submitError ? <p>{submitError}</p> : null}

      <ul className="actions pagination">
        <li>
          <button
            onClick={handleSubmit}
            disabled={!savingAllowed}
            className="button large next"
          >
            {`Kjósa um ${Name}`}
          </button>
        </li>
      </ul>
    </div>
  );
};

export default Rules;
