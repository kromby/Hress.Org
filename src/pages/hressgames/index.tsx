import { useEffect } from "react";
import { useParams } from "react-router-dom";
import { Post } from "../../components";
import { useHressGames } from "../../hooks/useHressGames";
import HressGamePost from "./hressGamePost";
import { parseId } from "./utils";

const LatestHressGame = () => {
  const { data: games, isLoading } = useHressGames();
  // The API returns the newest first.
  const latest = games?.[0];

  useEffect(() => {
    if (!latest) {
      document.title = "Hressleikinn | Hress.Org";
    }
  }, [latest]);

  return latest ? (
    <HressGamePost id={latest.id} />
  ) : (
    <Post
      title="Hressleikinn"
      body={<p>{isLoading ? "Sæki gögn..." : "Ekki tókst að sækja síðuna."}</p>}
    />
  );
};

/** The Hressleikur in the address, or the newest one. */
const HressGames = () => {
  const { id } = useParams();

  return (
    <div id="main">
      {id === undefined ? (
        <LatestHressGame />
      ) : (
        <HressGamePost id={parseId(id)} />
      )}
    </div>
  );
};

export default HressGames;
