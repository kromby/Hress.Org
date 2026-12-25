import { Link } from "react-router-dom";
import {
  HressMiniPost,
  HressMiniPosts,
  HressSidebar,
  hressImageUrl,
  useHressAuth,
} from "../hress";
import {
  useCurrentSeason,
  useLatestMessage,
  useSeasonBeers,
  useSeasonWinners,
  useTopBeer,
} from "../hooks/useBeerApi";
import { RankedBeer, Season } from "../types";
import BeerCover from "./BeerCover";
import { formatTime } from "../../../components/chat/chat";
import "./BeerSidebar.css";

// Icelandic agrees with the last digit: 1, 21 and 31 take the singular, 11 doesn't.
const isSingular = (n: number) => n % 10 === 1 && n % 100 !== 11;

export const formatAverage = (average: number) =>
  average.toLocaleString("is-IS", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

export const tastedText = (tasted: number, total: number) =>
  `${tasted} af ${total} ${isSingular(total) ? "bjór" : "bjórum"} ${
    isSingular(tasted) ? "smakaður" : "smakaðir"
  }`;

const scoreText = ({ average, ratingCount }: RankedBeer) =>
  `${formatAverage(average)} · (${ratingCount} atkvæði)`;

const seasonYear = (season: Season) =>
  new Date(season.startDate).getUTCFullYear();

// "Staðan 2026": how many of the season's beers I've rated.
const SeasonProgress = ({ season }: { season: Season }) => {
  const { data: beers } = useSeasonBeers(season.id);
  if (!beers || beers.length === 0) return null;

  const tasted = beers.filter((summary) => summary.myRating).length;
  const percent = Math.round((tasted / beers.length) * 100);
  const text = tastedText(tasted, beers.length);

  return (
    <HressMiniPost
      title={`Staðan ${seasonYear(season)}`}
      description={text}
      className="beer-side"
      testId="season-progress"
    >
      <div
        className="beer-side-progress"
        role="progressbar"
        aria-label={text}
        aria-valuemin={0}
        aria-valuemax={beers.length}
        aria-valuenow={tasted}
      >
        <div style={{ width: `${percent}%` }} />
      </div>
      <p className="beer-side-more">
        <Link to="/beer/my-ratings">Mínar einkunnir →</Link>
      </p>
    </HressMiniPost>
  );
};

const AVATAR_WIDTH = 80;
const PHOTO_WIDTH = 600;

// The newest chat message in the season under its beer's name, hidden until
// someone posts. A photo shows above the title, as in the theme's mini-posts.
const LatestComment = ({ season }: { season: Season }) => {
  const { data: latest } = useLatestMessage(season.id);
  if (!latest) return null;

  const { beer, message } = latest;
  const beerPath = `/beer/${encodeURIComponent(beer.id)}`;
  const author = message.authorImageID
    ? {
        name: message.username,
        photoUrl: hressImageUrl(message.authorImageID, AVATAR_WIDTH),
      }
    : undefined;
  const photo = message.imageID ? (
    <Link to={beerPath} className="image beer-side-photo">
      <img
        src={hressImageUrl(message.imageID, PHOTO_WIDTH)}
        alt={`Mynd frá ${message.username}`}
      />
    </Link>
  ) : undefined;

  return (
    <HressMiniPost
      title={beer.name}
      href={beerPath}
      className={author ? "beer-side beer-side-has-author" : "beer-side"}
      testId="latest-comment"
      author={author}
      image={photo}
    >
      {message.text ? <p className="beer-side-quote">{message.text}</p> : null}
      <p className="published">
        {message.username} ·{" "}
        <time dateTime={message.created}>{formatTime(message.created)}</time>
      </p>
    </HressMiniPost>
  );
};

// The top beer's name, linked to its page, and its score.
const TopBeerText = ({ top, path }: { top: RankedBeer; path: string }) => (
  <div>
    <h4>
      <Link to={path}>{top.beer.name}</Link>
    </h4>
    <p className="published" data-testid="top-beer-score">
      {scoreText(top)}
    </p>
  </div>
);

// "Efstur í ár": the season's top beer, hidden until the API has one.
const TopBeer = ({ season }: { season: Season }) => {
  const { data: top } = useTopBeer(season.id);
  if (!top) return null;

  const beerPath = `/beer/${encodeURIComponent(top.beer.id)}`;

  return (
    <HressMiniPost title="Efstur í ár" className="beer-side" testId="top-beer">
      <div className="beer-side-beer">
        {/* The name links to the same page, so screen readers skip this one. */}
        <Link
          to={beerPath}
          className="beer-side-cover"
          tabIndex={-1}
          aria-hidden="true"
        >
          <BeerCover beer={top.beer} />
        </Link>
        <TopBeerText top={top} path={beerPath} />
      </div>
      <p className="beer-side-more">
        <Link to="/beer/leaderboard">Sjá stigatöflu →</Link>
      </p>
    </HressMiniPost>
  );
};

// "Jólabjór ársins": the winners of earlier seasons of the same type, hidden
// while there are none. Their beers aren't linked: the beer page only shows
// beers in the current season.
const Winners = ({ season }: { season: Season }) => {
  const { data: winners } = useSeasonWinners(season.id);
  if (!winners || winners.length === 0) return null;

  const heading = season.typeName
    ? `${season.typeName} ársins`
    : "Sigurvegarar fyrri ára";

  return (
    <HressMiniPost
      title={heading}
      className="beer-side"
      testId="season-winners"
    >
      <ul className="beer-side-winners">
        {winners.map(({ seasonID, year, winner }) => (
          <li key={seasonID}>
            <span className="beer-side-year">{year}</span>
            <span className="beer-side-name">{winner.beer.name}</span>
            <span className="published">{formatAverage(winner.average)}</span>
          </li>
        ))}
      </ul>
    </HressMiniPost>
  );
};

// The sidebar of the season page (/beer). Only that page has one.
const BeerSidebar = () => {
  const { isLoggedIn } = useHressAuth();
  const { data: season } = useCurrentSeason();

  // Logged-out visitors are sent to the login page by the main column.
  if (!isLoggedIn) return null;

  return (
    <HressSidebar
      title={season?.name ?? "Bjór"}
      description="Bjórar tímabilsins"
    >
      {season && (
        <HressMiniPosts className="beer-side-posts">
          <SeasonProgress season={season} />
          <LatestComment season={season} />
          <TopBeer season={season} />
          <Winners season={season} />
        </HressMiniPosts>
      )}
    </HressSidebar>
  );
};

export default BeerSidebar;
