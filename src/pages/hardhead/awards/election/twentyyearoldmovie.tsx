import { useState } from "react";
import config from "react-global-configuration";
import axios from "axios";
import { Post } from "../../../../components";
import HardheadBody from "../../components/hardheadbody";
import { useAuth } from "../../../../context/auth";
import { useHardheadNightsByHref } from "../../../../hooks/hardhead/useHardhead";
import { ElectionModuleProps } from ".";
import { useLocation, useNavigate } from "react-router-dom";
import { isElectionClosed } from "./electionClosed";

const TwentyYearOldMovie = ({
  ID,
  Name,
  Href,
  onSubmit,
}: ElectionModuleProps) => {
  const { authTokens } = useAuth();
  const {
    nights: movies,
    hasData,
    isLoading,
    isError,
    refetch,
  } = useHardheadNightsByHref(Href);
  const showLoadError = isError && !hasData;
  const [value, setValue] = useState(-1);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const location = useLocation();

  const handleSubmit = async () => {
    if (authTokens === undefined) {
      navigate("/login", { state: { from: location.pathname } });
      return;
    }

    try {
      const url = `${config.get("apiPath")}/api/elections/${ID}/vote`;
      await axios.post(url, [{ EventID: ID, Value: value }], {
        headers: { "X-Custom-Authorization": `token ${authTokens.token}` },
      });
      // Only call onSubmit if the request succeeds
      onSubmit();
    } catch (e) {
      console.error(e);
      if (isElectionClosed(e)) {
        // Moves on to the page saying the election is over.
        onSubmit();
        return;
      }
      // Extract meaningful error message
      const errorMessage =
        e instanceof Error
          ? e.message
          : (e as any)?.response?.data?.message ||
            (e as any)?.response?.statusText ||
            "Óþekkt villa";
      setError(`Villa við að kjósa mynd: ${errorMessage}`);
    }
  };

  const handleChange = (event: number) => {
    setValue(event);
  };

  return (
    <div>
      <Post
        id={ID}
        title={Name}
        body={
          <section>
            <p>
              Veldu þá mynd sem þig langar til að sjá á uppgjörskvöldinu í
              janúar, smelltu síðan á <b>Kjósa</b> neðst á síðunni til að halda
              áfram
            </p>
          </section>
        }
      />
      {isLoading ? (
        <Post id="loading" title="Sæki myndir..." />
      ) : showLoadError ? (
        <Post
          id="error"
          title="Ekki tókst að sækja myndir"
          body={
            <section>
              <p>Villa kom upp við að sækja myndir. Reyndu aftur.</p>
              <button
                type="button"
                className="button"
                onClick={() => refetch()}
              >
                Reyna aftur
              </button>
            </section>
          }
        />
      ) : (
        movies.map((hardhead) => (
          <Post
            key={hardhead.id}
            id={hardhead.id}
            title={hardhead.name}
            date={hardhead.date}
            dateFormatted={hardhead.dateString}
            body={
              <HardheadBody
                id={hardhead.id}
                name={hardhead.name}
                description={hardhead.description}
                viewNight={false}
                viewGuests={false}
                imageHeight={"270px"}
                movie={hardhead.movie}
                viewMovie
                dateShown={hardhead.date}
              />
            }
            actions={
              <ul className="actions">
                <div
                  key={hardhead.id}
                  onClick={() => handleChange(hardhead.id)}
                >
                  <input
                    type="radio"
                    radioGroup={"id_radio"}
                    checked={hardhead.id === value}
                    onChange={() => handleChange(hardhead.id)}
                  />
                  <label>Ég vil sjá þessa mynd</label>
                </div>
              </ul>
            }
          />
        ))
      )}

      <ul className="actions pagination">
        {error ? (
          <li>
            <b>
              {error}
              <br />
            </b>
          </li>
        ) : null}
        <li>
          <button
            onClick={handleSubmit}
            disabled={value === -1}
            className="button large next"
          >{`Kjósa ${Name}`}</button>
        </li>
      </ul>
    </div>
  );
};

export default TwentyYearOldMovie;
