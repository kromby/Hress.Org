import { useState, useEffect } from "react";
import config from "react-global-configuration";
import axios from "axios";
import { useAuth } from "../../../context/auth";
import TypeAheadDropDown from "../../../components/typeAheadDropDown";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import "./movieEdit.css";

const MovieEdit = ({ id }) => {
  const { authTokens } = useAuth();
  const params = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [data, setData] = useState({ visible: false, saving: false });
  const [buttonEnabled, setButtonEnabled] = useState(false);
  const [imagePath, setImagePath] = useState("");
  const [imageGetEnabled, setImageGetEnabled] = useState(false);
  const [actor, setActor] = useState("");
  const [movieName, setMovieName] = useState("");
  const [imdbUrl, setImdbUrl] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [reason, setReason] = useState("");
  const [posterPhotoID, setPosterPhotoID] = useState();
  const [ID, setID] = useState();
  const [movieKills, setMovieKills] = useState();
  const [hardheadKills, setHardheadKills] = useState();
  const [omdbData, setOmdbData] = useState();
  const [message, setMessage] = useState("");

  const movieUrl = `${config.get("apiPath")}/api/movies/${id}`;

  useEffect(() => {
    if (authTokens === undefined) {
      navigate("/login", { state: { from: location.pathname } });
      return;
    }

    const getMovieData = () => {
      axios
        .get(movieUrl)
        .then((response) => {
          if (response.data !== undefined) {
            if (response.data.youtubeUrl) {
              response.data.youtubeUrl = `https://www.youtube.com/watch?v=${response.data.youtubeUrl}`;
            }

            setID(response.data.id);
            setMovieName(response.data.name);
            setActor(response.data.actor);
            setImdbUrl(response.data.imdbUrl);
            setYoutubeUrl(response.data.youtubeUrl);
            setReason(response.data.reason);
            setImagePath(
              response.data.posterPhoto ? response.data.posterPhoto.href : ""
            );
            setData({ visible: true });
            setMovieKills(response.data.movieKillCount);
            setHardheadKills(response.data.hardheadKillCount);
          }
        })
        .catch((error) => {
          if (error.response.status === 404) {
            console.log("[MovieEdit] Movie not found");
          } else {
            console.error("[MovieEdit] Error getting movie.");
            console.log(error);
            setData({ visible: false });
          }
        });
    };

    getMovieData();
  }, [params, movieUrl]);

  const saveMovieInfo = (movieInfo) => {
    try {
      const url = `${config.get("apiPath")}/api/movies/${id}/info`;
      axios.put(url, movieInfo, {
        headers: { "X-Custom-Authorization": `token ${authTokens.token}` },
      });
    } catch (error) {
      setMessage(
        "Engar áhyggjur en það tókst ekki að vista ítar upplýsingar með myndinni þinni."
      );
      console.error("[MovieEdit] Error saving movie info.");
      console.error(error);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setButtonEnabled(false);
    setData({ visible: data.visible, saved: false });
    if (authTokens !== undefined) {
      event.preventDefault();
      try {
        await axios.put(
          movieUrl,
          {
            ID,
            Name: movieName,
            Actor: actor,
            ImdbUrl: imdbUrl,
            YoutubeUrl: youtubeUrl,
            Reason: reason,
            PosterPhotoID: posterPhotoID,
            MovieKillCount: movieKills,
            HardheadKillCount: hardheadKills,
          },
          {
            headers: { "X-Custom-Authorization": `token ${authTokens.token}` },
          }
        );

        if (omdbData) {
          saveMovieInfo(omdbData);
        }

        setData({
          saved: true,
          error: data.error,
          isLoaded: data.isLoaded,
          visible: data.visible,
          minDate: data.minDate,
          maxDate: data.maxDate,
          saving: false,
        });
      } catch (e) {
        console.error("[MovieEdit] Error saving movie.");
        console.error(e);
        setData({ visible: data.visible, saving: false });
        setMessage("Villa í að vista mynd");
        setButtonEnabled(true);
      }
    }
  };

  const handleActorChange = (event) => {
    setActor(event.target.value);
    setButtonEnabled(true);
  };
  const handleImdbChange = (event) => {
    setImdbUrl(event.target.value);
    setButtonEnabled(true);
  };
  const handleYoutubeChange = (event) => {
    setYoutubeUrl(event.target.value);
    setButtonEnabled(true);
  };
  const handleReasonChange = (event) => {
    setReason(event.target.value);
    setButtonEnabled(true);
  };
  const handlePosterChange = (event) => {
    setImagePath(event.target.value);
    setImageGetEnabled(event.target.value.length > 6 && movieName.length > 1);
  };
  const digitsOnly = (event) => {
    const value = event.target.value.replace(/\D/g, "");
    event.target.value = value;
    return value;
  };
  const handleMovieKillsChange = (event) => {
    setMovieKills(digitsOnly(event));
    setButtonEnabled(true);
  };
  const handleHardhaedKillsChanges = (event) => {
    setHardheadKills(digitsOnly(event));
    setButtonEnabled(true);
  };

  const getPostImage = async (event, path) => {
    if (event) {
      event.preventDefault();
    }
    setImageGetEnabled(false);

    const useImagePath = path ? path : imagePath;

    if (authTokens !== undefined) {
      try {
        const response = await axios.post(
          `${config.get("imagePath")}/api/Images`,
          {
            source: useImagePath,
            name: movieName,
          }
        );
        if (response.status === 201) {
          if (response.data) {
            setPosterPhotoID(response.data.id);
            setImagePath(`/api/Images/${response.data.id}/content`);
            setButtonEnabled(true);
          }
        }
      } catch (e) {
        console.error("[MovieEdit] Error saving new movie poster");
        console.error(e);
        setImageGetEnabled(true);
      }
    }
  };

  const movieCallback = async (imdbId) => {
    try {
      const response = await axios.get(
        `https://www.omdbapi.com/?apikey=${config.get("omdb")}&i=${imdbId}`
      );

      setMovieName(response.data.Title);
      setActor(response.data.Actors.split(",")[0]);
      setImdbUrl(`https://www.imdb.com/title/${imdbId}`);
      if (response.data.Poster !== "N/A") {
        setImagePath(response.data.Poster);
        getPostImage(null, response.data.Poster);
      }
      setImageGetEnabled(true);
      setButtonEnabled(true);
      setOmdbData(response.data);
    } catch (e) {
      console.error("[MovieEdit] Error getting data from omdbapi");
      console.error(e);
    }
  };

  return (
    <section>
      <h3>Myndin</h3>
      {imagePath ? (
        <span className="image right">
          {imagePath.startsWith("http") ? (
            <img src={imagePath} alt={movieName} />
          ) : (
            <img src={config.get("apiPath") + imagePath} alt={movieName} />
          )}
        </span>
      ) : null}
      <form onSubmit={handleSubmit}>
        <div className="row gtr-uniform">
          <div className="col-6 col-12-small">
            <label htmlFor="movie-name">Nafn myndar</label>
            <TypeAheadDropDown
              id="movie-name"
              defaultValue={movieName}
              placeholder=""
              callback={(newId) => movieCallback(newId)}
            />
          </div>
          <div className="col-6 col-12-small">
            <label htmlFor="actor">Harðhaus</label>
            <input
              id="actor"
              type="text"
              name="actor"
              onChange={(ev) => handleActorChange(ev)}
              defaultValue={actor}
            />
          </div>
          <div className="col-6 col-12-small">
            <label htmlFor="movieKills">Heildardráp (valfrjálst)</label>
            <input
              id="movieKills"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              name="movieKills"
              onChange={(ev) => handleMovieKillsChange(ev)}
              defaultValue={movieKills}
            />
          </div>
          <div className="col-6 col-12-small">
            <label htmlFor="hardheadKills">Harðhausadráp (valfrjálst)</label>
            <input
              id="hardheadKills"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              name="hardheadKills"
              onChange={(ev) => handleHardhaedKillsChanges(ev)}
              defaultValue={hardheadKills}
            />
          </div>
          <div className="col-12">
            <label htmlFor="imdb">Slóð á IMDB (valfrjálst)</label>
            <input
              id="imdb"
              type="text"
              inputMode="url"
              name="imdb"
              onChange={(ev) => handleImdbChange(ev)}
              defaultValue={imdbUrl}
              placeholder="https://www.imdb.com/title/…"
            />
          </div>
          <div className="col-12">
            <label htmlFor="youtube">
              Slóð á trailer á Youtube (valfrjálst)
            </label>
            <input
              id="youtube"
              type="text"
              inputMode="url"
              name="youtube"
              onChange={(ev) => handleYoutubeChange(ev)}
              defaultValue={youtubeUrl}
              placeholder="https://www.youtube.com/watch?v=…"
            />
          </div>
          <div className="col-12">
            <label htmlFor="reason">Ástæða fyrir mynd? (valfrjálst)</label>
            <textarea
              id="reason"
              name="reason"
              rows="3"
              onChange={(ev) => handleReasonChange(ev)}
              defaultValue={reason}
            />
          </div>
          <div className="col-8 col-12-small">
            <label htmlFor="poster">Slóð á poster (valfrjálst)</label>
            <input
              id="poster"
              type="text"
              inputMode="url"
              name="poster"
              onChange={(ev) => handlePosterChange(ev)}
              defaultValue={imagePath}
              placeholder="https://…"
            />
          </div>
          <div className="col-4 col-12-small movie-poster-action">
            <button
              type="button"
              className="button small"
              disabled={!imageGetEnabled}
              onClick={(ev) => getPostImage(ev)}
            >
              Sækja mynd
            </button>
          </div>
          <div className="col-12">
            {data.saved ? (
              <b>
                Mynd vistuð!
                <br />
              </b>
            ) : null}
            {message ? (
              <>
                <i>{message}</i>
                <br />
              </>
            ) : null}
            <button className="button large" disabled={!buttonEnabled}>
              Vista mynd
            </button>
          </div>
        </div>
      </form>
    </section>
  );
};

export default MovieEdit;
