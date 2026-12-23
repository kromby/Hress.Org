import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import LoginRedirect from "./LoginRedirect";
import { formatAverage, tastedText } from "./components/BeerSidebar";
import { HressPage, useHressAuth } from "./hress";
import {
  isUnauthorized,
  useCurrentSeason,
  useSeasonBeers,
} from "./hooks/useBeerApi";
import { BeerSummary, MIN_RATINGS_FOR_AVERAGE, Season } from "./types";
import "./myRatings.css";

type SortBy = "stars" | "date";

const BackLink = () => (
  <p>
    <Link to="/beer">← Allir bjórar</Link>
  </p>
);

export const formatRatingDate = (iso: string) =>
  new Date(iso).toLocaleDateString("is-IS", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const timestamp = (iso?: string): number => {
  if (!iso) return -Infinity;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? -Infinity : parsed;
};

const compareByName = (a: BeerSummary, b: BeerSummary) =>
  a.beer.name.localeCompare(b.beer.name, "is");

// Sorts the user's rated beers either by my stars (desc, then newest first) or
// by rating date (newest first, then stars desc), breaking ties by Icelandic name.
const sortRatings = (rated: BeerSummary[], sortBy: SortBy): BeerSummary[] => {
  const copy = [...rated];
  copy.sort((a, b) => {
    const starsCmp = (b.myRating ?? 0) - (a.myRating ?? 0);
    const dateCmp = timestamp(b.myRatedAt) - timestamp(a.myRatedAt);
    if (sortBy === "date") {
      if (dateCmp !== 0) return dateCmp;
      if (starsCmp !== 0) return starsCmp;
      return compareByName(a, b);
    }
    if (starsCmp !== 0) return starsCmp;
    if (dateCmp !== 0) return dateCmp;
    return compareByName(a, b);
  });
  return copy;
};

interface MyRatingsListProps {
  season: Season;
  summaries: BeerSummary[];
}

const MyRatingsList = ({ season, summaries }: MyRatingsListProps) => {
  const [sortBy, setSortBy] = useState<SortBy>("stars");

  const rated = useMemo(
    () => summaries.filter((s) => s.myRating !== undefined),
    [summaries]
  );
  const sorted = useMemo(() => sortRatings(rated, sortBy), [rated, sortBy]);
  const myAverage = useMemo(() => {
    if (rated.length === 0) return undefined;
    const sum = rated.reduce((total, s) => total + (s.myRating ?? 0), 0);
    return sum / rated.length;
  }, [rated]);

  return (
    <HressPage title="Mínar einkunnir" description={season.name}>
      {!season.isOpen && (
        <p data-testid="season-closed">Þetta tímabil er búið.</p>
      )}
      {rated.length === 0 ? (
        <p data-testid="no-ratings">
          Þú hefur ekki gefið neinum bjór einkunn á þessu tímabili enn.
        </p>
      ) : (
        <>
          <p className="beer-my-ratings-summary" data-testid="my-summary">
            {tastedText(rated.length, summaries.length)}
            {myAverage !== undefined && (
              <> · Meðaltal þitt: {formatAverage(myAverage)}</>
            )}
          </p>
          <div className="beer-my-ratings-controls">
            <label htmlFor="my-ratings-sort">Raða eftir</label>
            <select
              id="my-ratings-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortBy)}
            >
              <option value="stars">Einkunn</option>
              <option value="date">Dagsetningu</option>
            </select>
          </div>
          <div className="table-wrapper">
            <table
              className="beer-my-ratings-table"
              aria-label="Mínar einkunnir"
            >
              <thead>
                <tr>
                  <th scope="col">Bjór</th>
                  <th className="beer-my-ratings-num" scope="col">
                    Mín einkunn
                  </th>
                  <th className="beer-my-ratings-num" scope="col">
                    Meðaltal
                  </th>
                  <th
                    className="beer-my-ratings-date beer-my-ratings-wide"
                    scope="col"
                  >
                    Dagsetning
                  </th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((summary) => {
                  const { beer, myRating, myRatedAt, average } = summary;
                  const beerPath = `/beer/${encodeURIComponent(beer.id)}`;
                  const formattedDate = myRatedAt
                    ? formatRatingDate(myRatedAt)
                    : undefined;
                  const avgLabel =
                    average === undefined
                      ? `Meðaltal sést við ${MIN_RATINGS_FOR_AVERAGE} einkunnir`
                      : `Meðaltal: ${formatAverage(average)} af 5`;

                  return (
                    <tr key={beer.id} data-testid={`rating-row-${beer.id}`}>
                      <th scope="row" className="beer-my-ratings-beer">
                        <Link to={beerPath} className="beer-my-ratings-name">
                          {beer.name}
                        </Link>
                        <span className="beer-my-ratings-producer">
                          {beer.producer}
                          {formattedDate && (
                            <span
                              className="beer-my-ratings-mobile-date"
                              aria-hidden="true"
                            >
                              {" "}
                              · {formattedDate}
                            </span>
                          )}
                        </span>
                      </th>
                      <td
                        className="beer-my-ratings-num"
                        data-testid="my-rating"
                      >
                        <span
                          role="img"
                          aria-label={`Þín einkunn: ${myRating} af 5`}
                        >
                          {myRating}
                          <span
                            className="beer-my-ratings-star"
                            aria-hidden="true"
                          >
                            ★
                          </span>
                        </span>
                      </td>
                      <td
                        className="beer-my-ratings-num beer-my-ratings-avg"
                        data-testid="average"
                        aria-label={avgLabel}
                      >
                        {average !== undefined ? formatAverage(average) : "–"}
                      </td>
                      <td
                        className="beer-my-ratings-date beer-my-ratings-wide"
                        data-testid="rated-at"
                      >
                        {myRatedAt && formattedDate ? (
                          <time dateTime={myRatedAt}>{formattedDate}</time>
                        ) : (
                          "–"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      <BackLink />
    </HressPage>
  );
};

// Everything the signed-in member has rated in the current season (/beer/my-ratings).
const MyRatingsPage = () => {
  const { signOut } = useHressAuth();
  const season = useCurrentSeason({ refetchOnWindowFocus: true });
  const beers = useSeasonBeers(season.data?.id, { refetchOnWindowFocus: true });
  const error = season.error ?? beers.error;
  const unauthorized = isUnauthorized(error);

  // The API rejected the stored token. Clear it, otherwise the login page
  // sees a token and sends the user straight back here.
  useEffect(() => {
    if (unauthorized) signOut();
  }, [unauthorized]);

  if (unauthorized) {
    return <LoginRedirect />;
  }

  if (season.isLoading || beers.isLoading) {
    return (
      <HressPage title="Mínar einkunnir">
        <p data-testid="my-ratings-loading">Sæki einkunnir…</p>
      </HressPage>
    );
  }

  const hasData = season.data !== undefined && beers.data !== undefined;
  if (error && !hasData) {
    return (
      <HressPage title="Mínar einkunnir">
        <p data-testid="my-ratings-error">Ekki tókst að sækja einkunnir.</p>
        <BackLink />
      </HressPage>
    );
  }

  if (!season.data) {
    return (
      <HressPage title="Mínar einkunnir">
        <p data-testid="no-season">Ekkert bjórtímabil er í gangi núna.</p>
        <BackLink />
      </HressPage>
    );
  }

  return <MyRatingsList season={season.data} summaries={beers.data ?? []} />;
};

export default MyRatingsPage;
