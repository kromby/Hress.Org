import config from "react-global-configuration";
import Guests from "./guests";
import Movie from "./movie";

/**
 * @param {{
 *   id: number,
 *   name?: string,
 *   description?: string,
 *   viewNight?: boolean,
 *   viewMovie?: boolean,
 *   viewGuests?: boolean,
 *   imageHeight?: string,
 *   movie?: any,
 *   dateShown?: string,
 *   guests?: any[],
 * }} props
 */
const HardheadBody = ({
  id,
  name,
  description,
  viewNight = true,
  viewMovie = true,
  viewGuests = true,
  imageHeight,
  movie,
  dateShown,
  guests,
}) => {
  const showNight = viewNight ?? true;
  const showMovie = viewMovie ?? true;
  const showGuests = viewGuests ?? true;

  return [
    movie?.posterPhoto?.href ? (
      <span key="A" className="image right">
        <img
          src={config.get("apiPath") + movie.posterPhoto.href}
          alt={name}
          style={{ height: imageHeight }}
        />
      </span>
    ) : null,
    showNight ? (
      <section key="0">
        <h3>Kvöldið</h3>
        <p>
          {description
            ? description
            : "Líklega hefur ekkert merkilegt gerst fyrst gestgjafi hefur ekki skráð neitt."}
        </p>
      </section>
    ) : null,
    showMovie ? (
      <Movie key="movie" id={id} movie={movie} dateShown={dateShown} />
    ) : null,
    showGuests ? (
      <Guests key="2" hardheadID={id} initialGuests={guests} />
    ) : null,
    <p key="3" />,
  ];
};

export default HardheadBody;
