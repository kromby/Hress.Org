import { useEffect } from "react";
import { Post } from "../../components";
import { useMission, useMissions } from "../../hooks/useMissions";
import MissionPost from "./missionPost";
import MissionTable from "./missionTable";
import { MISSION_STORY } from "./story";

const LATEST = "Síðasta mission";

const LatestMission = ({ id }: { id: number }) => {
  const { data: details, isLoading } = useMission(id);

  return details ? (
    <MissionPost details={details} label={LATEST} href={`/mission/${id}`} />
  ) : (
    <Post
      title={LATEST}
      body={
        <p>
          {isLoading ? "Sæki gögn..." : "Ekki tókst að sækja síðasta mission."}
        </p>
      }
    />
  );
};

const Missions = () => {
  const { data: missions, isLoading } = useMissions();
  // The API returns the highest number first.
  const [latest, ...others] = missions ?? [];

  useEffect(() => {
    document.title = "Mission ÁTVR | Hress.Org";
  }, []);

  return (
    <div id="main">
      <Post title="Mission ÁTVR" body={<p>{MISSION_STORY}</p>} />
      {latest ? <LatestMission id={latest.id} /> : null}
      <Post
        title="Önnur mission"
        body={
          missions ? (
            <MissionTable missions={others} />
          ) : (
            <p>{isLoading ? "Sæki gögn..." : "Ekki tókst að sækja listann."}</p>
          )
        }
      />
    </div>
  );
};

export default Missions;
