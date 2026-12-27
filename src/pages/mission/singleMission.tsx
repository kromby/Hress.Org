import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { Post } from "../../components";
import { useMission } from "../../hooks/useMissions";
import MissionPost, { missionTitle } from "./missionPost";

const SingleMission = () => {
  const { id: rawId = "" } = useParams();
  const id = /^\d+$/.test(rawId) ? Number(rawId) : undefined;
  const { data: details, isLoading, error } = useMission(id);
  const title = details ? missionTitle(details.mission) : "Mission ÁTVR";

  useEffect(() => {
    document.title = `${title} | Hress.Org`;
  }, [title]);

  const status = (error as { response?: { status?: number } } | null)?.response
    ?.status;
  const failure =
    id === undefined || status === 404
      ? "Þetta mission fannst ekki."
      : "Ekki tókst að sækja síðuna.";

  return (
    <div id="main">
      {details ? (
        <MissionPost details={details} />
      ) : (
        <Post
          title={title}
          body={<p>{isLoading ? "Sæki gögn..." : failure}</p>}
        />
      )}
      <ul className="actions">
        <li>
          <Link to="/mission" className="button">
            Öll mission
          </Link>
        </li>
      </ul>
    </div>
  );
};

export default SingleMission;
