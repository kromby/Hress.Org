import { MovieInfo as MovieInfoType } from "../../../types/movieInfo";
import { toValidDate } from "../../../utils/validDate";
import {
  getRatingSourceLabel,
  normalizeRatingSource,
  RatingSourceIcon,
  RatingSourceKey,
} from "./ratingSourceIcon";
import "./movieInfo.css";

interface MovieInfoProps {
  movieInfo?: MovieInfoType | null;
}

interface DetailItem {
  label: string;
  value: string;
  wide?: boolean;
}

interface RatingEntry {
  source: string;
  sourceKey: RatingSourceKey;
  label: string;
  value: string;
  votes?: string;
}

const RATING_SOURCE_ORDER: Record<RatingSourceKey, number> = {
  imdb: 0,
  "rotten-tomatoes": 1,
  metacritic: 2,
  other: 3,
};

const CREW_ROLE_ORDER: Record<string, number> = {
  Director: 0,
  Writer: 1,
  Actor: 2,
};

const isDisplayValue = (value?: string | null): value is string => {
  if (!value) {
    return false;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.toUpperCase() !== "N/A";
};

const formatReleaseDate = (value?: string): string | null => {
  const date = toValidDate(value);
  if (!date || date.getUTCFullYear() < 1900) {
    return null;
  }

  return date.toLocaleDateString("is-IS", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const getCrewRoleName = (role: string) => {
  if (role === "Director") {
    return "leikstjóri";
  }
  if (role === "Writer") {
    return "handritshöfundur";
  }
  if (role === "Actor") {
    return "leikari";
  }

  return "annað";
};

const getCrewRoleOrder = (role: string) => CREW_ROLE_ORDER[role] ?? 3;

const buildDetailItems = (movieInfo: MovieInfoType): DetailItem[] => {
  const items: DetailItem[] = [];

  const genres = (movieInfo.genre ?? []).filter(isDisplayValue);
  if (genres.length > 0) {
    items.push({ label: "Tegund", value: genres.join(", ") });
  }

  const languages = (movieInfo.language ?? []).filter(isDisplayValue);
  if (languages.length > 0) {
    items.push({ label: "Tungumál", value: languages.join(", ") });
  }

  if (isDisplayValue(movieInfo.country)) {
    items.push({ label: "Land", value: movieInfo.country.trim() });
  }

  const released = formatReleaseDate(movieInfo.released);
  if (released) {
    items.push({ label: "Frumsýnd", value: released });
  }

  if (isDisplayValue(movieInfo.boxOffice)) {
    items.push({ label: "Tekjur", value: movieInfo.boxOffice.trim() });
  }

  if (isDisplayValue(movieInfo.rated)) {
    items.push({ label: "Aldursflokkun", value: movieInfo.rated.trim() });
  }

  if (isDisplayValue(movieInfo.production)) {
    items.push({
      label: "Framleiðandi",
      value: movieInfo.production.trim(),
    });
  }

  if (isDisplayValue(movieInfo.awards)) {
    items.push({
      label: "Verðlaun",
      value: movieInfo.awards.trim(),
      wide: true,
    });
  }

  return items;
};

const buildRatings = (movieInfo: MovieInfoType): RatingEntry[] => {
  const entries: RatingEntry[] = [];
  const seenKeys = new Set<RatingSourceKey>();

  const formattedVotes =
    movieInfo.imdbVotes && movieInfo.imdbVotes > 0
      ? movieInfo.imdbVotes.toLocaleString("is-IS")
      : undefined;

  if (movieInfo.ratings) {
    for (const [source, rawValue] of Object.entries(movieInfo.ratings)) {
      if (!isDisplayValue(rawValue)) {
        continue;
      }

      const sourceKey = normalizeRatingSource(source);
      if (sourceKey !== "other") {
        seenKeys.add(sourceKey);
      }

      entries.push({
        source,
        sourceKey,
        label: getRatingSourceLabel(source),
        value: rawValue.trim(),
        votes: sourceKey === "imdb" ? formattedVotes : undefined,
      });
    }
  }

  if (!seenKeys.has("imdb") && movieInfo.imdbRating > 0) {
    entries.push({
      source: "Internet Movie Database",
      sourceKey: "imdb",
      label: "IMDb",
      value: `${movieInfo.imdbRating}/10`,
      votes: formattedVotes,
    });
  }

  if (!seenKeys.has("metacritic") && isDisplayValue(movieInfo.metascore)) {
    const metascore = movieInfo.metascore.trim();
    entries.push({
      source: "Metacritic",
      sourceKey: "metacritic",
      label: "Metacritic",
      value: metascore.includes("/") ? metascore : `${metascore}/100`,
    });
  }

  return entries.sort(
    (a, b) =>
      RATING_SOURCE_ORDER[a.sourceKey] - RATING_SOURCE_ORDER[b.sourceKey]
  );
};

const MovieInfo = ({ movieInfo }: MovieInfoProps) => {
  if (!movieInfo) {
    return null;
  }

  const detailItems = buildDetailItems(movieInfo);
  const ratings = buildRatings(movieInfo);
  const description = isDisplayValue(movieInfo.description)
    ? movieInfo.description.trim()
    : null;
  const crew = (movieInfo.crew ?? [])
    .filter((member) => isDisplayValue(member.name))
    .sort((a, b) => {
      const roleDiff = getCrewRoleOrder(a.role) - getCrewRoleOrder(b.role);
      if (roleDiff !== 0) {
        return roleDiff;
      }
      return a.name.localeCompare(b.name, "is");
    });

  if (
    detailItems.length === 0 &&
    ratings.length === 0 &&
    !description &&
    crew.length === 0
  ) {
    return null;
  }

  return (
    <div className="movie-info">
      {detailItems.length > 0 ? (
        <div className="movie-info-section">
          <h4>Nánari upplýsingar</h4>
          <div className="movie-info-details-grid">
            {detailItems.map(({ label, value, wide }) => (
              <div
                key={label}
                className={
                  wide
                    ? "movie-info-detail movie-info-detail--wide"
                    : "movie-info-detail"
                }
              >
                <strong className="movie-info-label">{label}</strong>
                <span className="movie-info-value">{value}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {ratings.length > 0 ? (
        <div className="movie-info-section">
          <h4>Einkunnir</h4>
          <div className="movie-info-ratings-grid">
            {ratings.map(({ source, label, value, votes }) => (
              <div key={source} className="movie-info-rating-card">
                <div className="movie-info-rating-header">
                  <RatingSourceIcon source={source} />
                  <strong className="movie-info-rating-source" title={source}>
                    {label}
                  </strong>
                </div>
                <div className="movie-info-rating-value">
                  <span className="movie-info-rating-score">{value}</span>
                  {votes ? (
                    <span className="movie-info-rating-votes">
                      ({votes} atkvæði)
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {description ? (
        <div className="movie-info-section">
          <h4>Lýsing</h4>
          <p className="movie-info-description">{description}</p>
        </div>
      ) : null}

      {crew.length > 0 ? (
        <div className="movie-info-section">
          <h4>Kvikmyndagerðarfólk og leikarar</h4>
          <div className="movie-info-crew-grid">
            {crew.map(({ role, name }) => (
              <div key={`${name}-${role}`} className="movie-info-crew-item">
                {name} –{" "}
                <span className="movie-info-crew-role">
                  {getCrewRoleName(role)}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default MovieInfo;
