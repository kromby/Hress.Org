import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { Post } from "../../components";
import { useHressGameChallenge } from "../../hooks/useHressGames";
import { HressGameChallenge, HressGameWinner } from "../../types/hressGame";
import HtmlText from "./htmlText";
import { isNotFound, parseId } from "./utils";
import "./hressgames.css";

const WinnerRow = ({
  winner: { year, position, user, result },
  showResult,
}: {
  winner: HressGameWinner;
  showResult: boolean;
}) => (
  <tr>
    <td>{year}</td>
    <td>{position ? `${position}.` : null}</td>
    <td>
      <Link to={`/gang/${user.id}`}>{user.username}</Link>
    </td>
    {showResult ? <td>{result}</td> : null}
  </tr>
);

const Winners = ({ winners }: { winners: HressGameWinner[] }) => {
  const hasResults = winners.some(({ result }) => result);

  return (
    <div className="table-wrapper">
      <table aria-label="Sigurvegarar">
        <thead>
          <tr>
            <th scope="col">Ár</th>
            <th scope="col">Sæti</th>
            <th scope="col">Nafn</th>
            {hasResults ? <th scope="col">Árangur</th> : null}
          </tr>
        </thead>
        <tbody>
          {winners.map((winner) => (
            <WinnerRow
              key={winner.id}
              winner={winner}
              showResult={hasResults}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
};

/** The parts of a challenge that aren't empty. */
const Details = ({ challenge }: { challenge: HressGameChallenge }) => (
  <>
    {challenge.description ? <HtmlText html={challenge.description} /> : null}
    {challenge.rules ? (
      <>
        <h3>Reglur</h3>
        <HtmlText html={challenge.rules} />
      </>
    ) : null}
    {challenge.winners?.length ? (
      <>
        <h3>Sigurvegarar</h3>
        <Winners winners={challenge.winners} />
      </>
    ) : null}
  </>
);

const Challenge = () => {
  const { id: rawId } = useParams();
  const id = parseId(rawId);
  const { data: challenge, isLoading, error } = useHressGameChallenge(id);
  const title = challenge?.name ?? "Þraut á Hressleiknum";

  useEffect(() => {
    document.title = `${title} | Hress.Org`;
  }, [title]);

  const failure =
    id === undefined || isNotFound(error)
      ? "Þessi þraut fannst ekki."
      : "Ekki tókst að sækja síðuna.";

  return (
    <div id="main">
      <Post
        title={title}
        body={
          challenge ? (
            <Details challenge={challenge} />
          ) : (
            <p>{isLoading ? "Sæki gögn..." : failure}</p>
          )
        }
      />
    </div>
  );
};

export default Challenge;
