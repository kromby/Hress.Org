import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { HressMain, HressPost } from "../hress";
import { useSeasonBeers } from "../hooks/useBeerApi";
import { Season } from "../types";
import BeerPost from "./BeerPost";

interface SeasonBeerListProps {
  season: Season;
}

const normalize = (text = "") => text.trim().toLocaleLowerCase("is");
const byName = (a: { beer: { name: string } }, b: { beer: { name: string } }) =>
  a.beer.name.localeCompare(b.beer.name, "is");

// The season's page: a post per beer and a button to register a new one, with
// a post for the season's notices above them when there are any. The nav bar
// search sends ?query=, which filters the beers by name or producer.
const SeasonBeerList = ({ season }: SeasonBeerListProps) => {
  const { data: beers, isLoading, isError } = useSeasonBeers(season.id);
  const [searchParams] = useSearchParams();
  const searchText = (searchParams.get("query") ?? "").trim();
  const query = normalize(searchText);
  const hasBeers = Boolean(beers && beers.length > 0);

  const shown = useMemo(
    () =>
      [...(beers ?? [])]
        .sort(byName)
        .filter(
          ({ beer }) =>
            normalize(beer.name).includes(query) ||
            normalize(beer.producer).includes(query)
        ),
    [beers, query]
  );

  const status = isLoading ? (
    <p data-testid="beers-loading">Sæki bjóra…</p>
  ) : isError ? (
    <p data-testid="beers-error">Ekki tókst að sækja bjórana.</p>
  ) : !hasBeers ? (
    <p data-testid="no-beers">Engir bjórar eru skráðir á tímabilið enn.</p>
  ) : query ? (
    <p data-testid="search-status">
      {shown.length === 0 ? "Enginn bjór fannst fyrir" : "Bjórar sem passa við"}{" "}
      „{searchText}“. <Link to="/beer">Sýna alla</Link>
    </p>
  ) : null;

  const closed = !season.isOpen && (
    <p data-testid="season-closed">Þetta tímabil er búið.</p>
  );

  // The season's name and "Bjórar tímabilsins" are in the sidebar, so the
  // season's post only shows when there's something to say.
  const notice = (closed || status) && (
    <HressPost title={season.name} description="Bjórar tímabilsins">
      {closed}
      {status}
    </HressPost>
  );

  return (
    <HressMain>
      {notice}
      {!isLoading && !isError && hasBeers && (
        <ul className="actions fit">
          <li>
            <Link
              to="/beer/leaderboard"
              className="button large fit"
              data-testid="leaderboard-link"
            >
              Stigatafla
            </Link>
          </li>
          <li>
            <Link
              to="/beer/my-ratings"
              className="button large fit"
              data-testid="my-ratings-link"
            >
              Mínar einkunnir
            </Link>
          </li>
        </ul>
      )}
      {shown.map((summary) => (
        <BeerPost key={summary.beer.id} summary={summary} />
      ))}
      {!isLoading && !isError && season.isOpen && (
        <Link
          to="/beer/register"
          className="button large fit"
          data-testid="register-beer"
        >
          Skrá nýjan bjór
        </Link>
      )}
    </HressMain>
  );
};

export default SeasonBeerList;
