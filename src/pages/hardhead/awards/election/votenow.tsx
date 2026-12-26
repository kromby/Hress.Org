import { Link } from "react-router-dom";
import { Post } from "../../../../components";
import { useElectionStatus } from "../../../../hooks/hardhead/useElectionStatus";

const VoteNow = () => {
  const { data: status } = useElectionStatus();

  if (!status?.isOpen) {
    return null;
  }

  return (
    <Post
      id="0"
      title="Harðhausakosningin"
      dateFormatted={status.start?.slice(0, 4)}
      body={
        <section>
          <p>
            <Link to="/hardhead/awards/election" className="button large">
              Kjósa núna!
            </Link>
          </p>
        </section>
      }
    />
  );
};

export default VoteNow;
