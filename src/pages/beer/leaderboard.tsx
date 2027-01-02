import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import LoginRedirect from "./LoginRedirect";
import { formatAlcohol } from "./components/BeerPost";
import { formatAverage } from "./components/BeerSidebar";
import { HressPage, useHressAuth } from "./hress";
import {
  isUnauthorized,
  LiveQueryOptions,
  useCurrentSeason,
  useSeasonBeers,
} from "./hooks/useBeerApi";
import { BeerSummary, MIN_RATINGS_FOR_AVERAGE, Season } from "./types";
import "./leaderboard.css";

type SortBy = "rank" | "ratings" | "alcohol" | "country";

// Poll an open leaderboard every minute so a phone left open during a tasting
// picks up new ratings and notices when the season closes.
export const LEADERBOARD_POLL_MS = 60_000;

const BackLink = () => (
  <p>
    <Link to="/beer">← Allir bjórar</Link>
  </p>
);

// Sorts the ranked section client-side. Default ("rank") keeps the backend's
// ranking order; other sorts are descending except country (Icelandic ascending),
// breaking ties by the original backend order.
const sortRanked = (ranked: BeerSummary[], sortBy: SortBy): BeerSummary[] => {
  if (sortBy === "rank") return ranked;

  const indexed = ranked.map((summary, index) => ({ summary, index }));
  indexed.sort((a, b) => {
    let cmp = 0;
    if (sortBy === "ratings") {
      cmp = (b.summary.ratingCount ?? 0) - (a.summary.ratingCount ?? 0);
    } else if (sortBy === "alcohol") {
      cmp =
        (b.summary.beer.alcoholPercentage ?? 0) -
        (a.summary.beer.alcoholPercentage ?? 0);
    } else if (sortBy === "country") {
      cmp = a.summary.beer.country.localeCompare(b.summary.beer.country, "is");
    }
    return cmp !== 0 ? cmp : a.index - b.index;
  });
  return indexed.map(({ summary }) => summary);
};

interface LeaderboardTableProps {
  rows: BeerSummary[];
  label: string;
}

const LeaderboardTable = ({ rows, label }: LeaderboardTableProps) => (
  <div className="table-wrapper">
    <table className="beer-leaderboard-table" aria-label={label}>
      <thead>
        <tr>
          <th className="beer-leaderboard-rank" scope="col">
            #
          </th>
          <th scope="col">Bjór</th>
          <th className="beer-leaderboard-num" scope="col">
            Meðaltal
          </th>
          <th className="beer-leaderboard-num" scope="col">
            Einkunnir
          </th>
          <th className="beer-leaderboard-num" scope="col">
            Mín
          </th>
          <th className="beer-leaderboard-num" scope="col">
            Spjall
          </th>
          <th className="beer-leaderboard-wide" scope="col">
            Land
          </th>
          <th
            className="beer-leaderboard-num beer-leaderboard-wide"
            scope="col"
          >
            Styrkleiki
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((summary) => {
          const { beer, rank, average, myRating } = summary;
          const ratingCount = summary.ratingCount ?? 0;
          const messageCount = summary.messageCount ?? 0;
          const alcohol = formatAlcohol(beer.alcoholPercentage);
          const beerPath = `/beer/${encodeURIComponent(beer.id)}`;

          return (
            <tr key={beer.id} data-testid={`beer-row-${beer.id}`}>
              <td className="beer-leaderboard-rank" data-testid="rank">
                {rank ?? "–"}
              </td>
              <th scope="row" className="beer-leaderboard-beer">
                <Link to={beerPath} className="beer-leaderboard-name">
                  {beer.name}
                </Link>
                <span className="beer-leaderboard-producer">
                  {beer.producer}
                  <span
                    className="beer-leaderboard-mobile-meta"
                    aria-hidden="true"
                  >
                    {" "}
                    · {beer.country} · {alcohol}
                  </span>
                </span>
              </th>
              <td
                className="beer-leaderboard-num beer-leaderboard-avg"
                data-testid="average"
              >
                {average !== undefined ? formatAverage(average) : "–"}
              </td>
              <td className="beer-leaderboard-num" data-testid="rating-count">
                {ratingCount}
              </td>
              <td className="beer-leaderboard-num" data-testid="my-rating">
                {myRating ? (
                  <span role="img" aria-label={`Þín einkunn: ${myRating} af 5`}>
                    {myRating}
                    <span className="beer-leaderboard-star" aria-hidden="true">
                      ★
                    </span>
                  </span>
                ) : (
                  "–"
                )}
              </td>
              <td className="beer-leaderboard-num" data-testid="message-count">
                {messageCount}
              </td>
              <td className="beer-leaderboard-wide" data-testid="country">
                {beer.country}
              </td>
              <td
                className="beer-leaderboard-num beer-leaderboard-wide"
                data-testid="alcohol"
              >
                {alcohol}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

interface SeasonLeaderboardProps {
  season: Season;
  summaries: BeerSummary[];
}

const SeasonLeaderboard = ({ season, summaries }: SeasonLeaderboardProps) => {
  const [sortBy, setSortBy] = useState<SortBy>("rank");

  // The API already returns ranked beers first (in rank order) and unranked
  // beers underneath (in Icelandic name order).
  const ranked = useMemo(
    () => summaries.filter((s) => s.rank !== undefined),
    [summaries]
  );
  const sortedRanked = useMemo(
    () => sortRanked(ranked, sortBy),
    [ranked, sortBy]
  );
  const unranked = useMemo(
    () => summaries.filter((s) => s.rank === undefined),
    [summaries]
  );

  return (
    <HressPage title="Stigatafla" description={season.name}>
      {!season.isOpen && (
        <p data-testid="season-closed">Þetta tímabil er búið – lokastaða.</p>
      )}
      {ranked.length > 0 && (
        <div className="beer-leaderboard-controls">
          <label htmlFor="leaderboard-sort">Raða eftir</label>
          <select
            id="leaderboard-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortBy)}
          >
            <option value="rank">Sæti</option>
            <option value="ratings">Fjöldi einkunna</option>
            <option value="alcohol">Styrkleiki</option>
            <option value="country">Land</option>
          </select>
        </div>
      )}
      <section data-testid="ranked">
        {sortedRanked.length > 0 ? (
          <LeaderboardTable
            rows={sortedRanked}
            label="Stigatafla tímabilsins"
          />
        ) : (
          <p data-testid="no-ranked">
            Enginn bjór er kominn með {MIN_RATINGS_FOR_AVERAGE} einkunnir enn.
          </p>
        )}
      </section>
      {unranked.length > 0 && (
        <section className="beer-leaderboard-unranked" data-testid="unranked">
          <h3>Óraðaðir bjórar</h3>
          <p className="beer-leaderboard-note">
            Þurfa minnst {MIN_RATINGS_FOR_AVERAGE} einkunnir til að komast á
            stigatöfluna.
          </p>
          <LeaderboardTable rows={unranked} label="Óraðaðir bjórar" />
        </section>
      )}
      <BackLink />
    </HressPage>
  );
};

// The season's live leaderboard (/beer/leaderboard).
const LeaderboardPage = () => {
  const { signOut } = useHressAuth();
  const season = useCurrentSeason({
    refetchOnWindowFocus: true,
    refetchInterval: LEADERBOARD_POLL_MS,
  });
  const liveOptions: LiveQueryOptions = {
    refetchOnWindowFocus: true,
    refetchInterval: season.data?.isOpen ? LEADERBOARD_POLL_MS : false,
  };
  const beers = useSeasonBeers(season.data?.id, liveOptions);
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
      <HressPage title="Stigatafla">
        <p data-testid="leaderboard-loading">Sæki stigatöflu…</p>
      </HressPage>
    );
  }

  // Keep showing a loaded table if a background poll or focus refetch fails.
  const hasData = season.data !== undefined && beers.data !== undefined;
  if (error && !hasData) {
    return (
      <HressPage title="Stigatafla">
        <p data-testid="leaderboard-error">Ekki tókst að sækja stigatöfluna.</p>
        <BackLink />
      </HressPage>
    );
  }

  if (!season.data) {
    return (
      <HressPage title="Stigatafla">
        <p data-testid="no-season">Ekkert bjórtímabil er í gangi núna.</p>
        <BackLink />
      </HressPage>
    );
  }

  const summaries = beers.data ?? [];
  if (summaries.length === 0) {
    return (
      <HressPage title="Stigatafla" description={season.data.name}>
        <p data-testid="no-beers">Engir bjórar eru skráðir á tímabilið enn.</p>
        <BackLink />
      </HressPage>
    );
  }

  return <SeasonLeaderboard season={season.data} summaries={summaries} />;
};

export default LeaderboardPage;
