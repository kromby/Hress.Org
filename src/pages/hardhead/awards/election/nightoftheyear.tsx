import config from "react-global-configuration";
import axios from "axios";
import { useQueryClient } from "@tanstack/react-query";
import Post from "../../../../components/post";
import { useAuth } from "../../../../context/auth";
import HardheadRating from "../../components/rating";
import HardheadBody from "../../components/hardheadbody";
import { useNavigate, useLocation } from "react-router-dom";
import { useHardheadNightsByHref } from "../../../../hooks/hardhead/useHardhead";
import { ElectionModuleProps } from ".";
import { HardheadNight } from "../../../../types/hardheadNight";
import { RatingsResponse } from "../../../../types/ratings";

const NightOfTheYear = ({ ID, Name, Href, onSubmit }: ElectionModuleProps) => {
  const { authTokens } = useAuth();
  const queryClient = useQueryClient();
  const { nights, hasData, isLoading, isError, refetch } =
    useHardheadNightsByHref(Href);
  const showLoadError = isError && !hasData;
  const navigate = useNavigate();
  const location = useLocation();

  const handleRatingSaved = (nightId: number, updated: RatingsResponse) => {
    queryClient.setQueryData<HardheadNight[]>(
      ["hardhead", "nights", Href],
      (existing) =>
        existing?.map((night) =>
          night.id === nightId ? { ...night, ratings: updated } : night
        )
    );
  };

  const handleSubmit = async () => {
    if (authTokens === undefined) {
      navigate("/login", { state: { from: location.pathname } });
      return;
    }

    try {
      const url = `${config.get("apiPath")}/api/elections/${ID}/vote`;
      await axios.post(url, [], {
        headers: { "X-Custom-Authorization": `token ${authTokens.token}` },
      });
    } catch (e) {
      console.error(e);
      // skipcq: JS-0052
      alert(e);
    }

    onSubmit();
  };

  return (
    <div>
      <Post
        id={ID}
        title={Name}
        body={
          <section>
            <p>
              Gefðu öllum kvöldunum sem þú mættir á einkunn, smelltu síðan á{" "}
              <i>Ljúka</i> neðst á síðunni til að halda áfram
            </p>
          </section>
        }
      />

      {isLoading ? (
        <Post id="loading" title="Sæki kvöld..." />
      ) : showLoadError ? (
        <Post
          id="error"
          title="Ekki tókst að sækja kvöld"
          body={
            <section>
              <p>Villa kom upp við að sækja kvöld ársins. Reyndu aftur.</p>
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
        nights.map((hardhead) => (
          <Post
            key={hardhead.id}
            id={hardhead.id}
            title={hardhead.name}
            description={`${hardhead.guestCount} gestir`}
            date={hardhead.date}
            dateFormatted={hardhead.dateString}
            author={hardhead.host}
            body={
              <HardheadBody
                id={hardhead.id}
                name={hardhead.name}
                description={hardhead.description}
                viewMovie={false}
                viewNight
                viewGuests
                movie={hardhead.movie}
                imageHeight={"270px"}
                dateShown={hardhead.date}
                guests={hardhead.guests}
              />
            }
            actions={<ul className="actions" />}
            stats={
              <HardheadRating
                id={hardhead.id}
                nightRatingVisible
                movieRatingVisible={false}
                initialRatings={hardhead.ratings}
                onRatingSaved={(updated) =>
                  handleRatingSaved(hardhead.id, updated)
                }
              />
            }
          />
        ))
      )}

      <ul className="actions pagination">
        <li>
          <button
            onClick={handleSubmit}
            disabled={isLoading || showLoadError}
            className="button large next"
          >
            {`Ljúka (${Name})`}
          </button>
        </li>
      </ul>
    </div>
  );
};

export default NightOfTheYear;
