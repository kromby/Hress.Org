import { useMemo } from "react";
import { useParams } from "react-router-dom";

import { useAward } from "../../../hooks/hardhead/useAward";
import { useAwardWinnersByHref } from "../../../hooks/hardhead/useAwardWinners";
import { Post } from "../../../components";
import AwardsWinners from "./awardsWinners";
import { WinnerEntity } from "../../../types/winnerEntity";

const AwardsByType = () => {
  const params = useParams();
  const awardId = params.id ? parseInt(params.id, 10) : 0;

  const { award, error, isLoading } = useAward(awardId);
  // Load all winners for this award in one call instead of one request per year.
  const {
    winners: allWinners,
    error: winnersError,
    isLoading: winnersLoading,
  } = useAwardWinnersByHref(
    award?.winners?.href ?? "",
    undefined,
    undefined,
    undefined,
    Boolean(award?.winners?.href)
  );

  const winnersByYear = useMemo(() => {
    const map = new Map<number, WinnerEntity[]>();
    if (!allWinners) return map;
    for (const winner of allWinners) {
      const list = map.get(winner.year) ?? [];
      list.push(winner);
      map.set(winner.year, list);
    }
    return map;
  }, [allWinners]);

  if (!params.id) return null;

  return (
    <div id="main">
      {isLoading && <div className="loading">Sæki gögn...</div>}
      {error && (
        <div className="error">Villa að sækja verðlaun: {error.message}</div>
      )}
      {award?.years
        ? award.years.map((year) => (
            <Post
              key={year.id}
              title={`${award.name} ${year.name}`}
              description={`Harðhausar sem fengu atkvæði: ${year.guestCount}`}
              body={
                <AwardsWinners
                  href={award.winners.href}
                  year={year.id}
                  position={undefined}
                  initialWinners={winnersByYear.get(Number(year.name)) ?? []}
                  loading={
                    winnersLoading ||
                    (allWinners === undefined && !winnersError)
                  }
                  fetchError={winnersError}
                />
              }
            />
          ))
        : null}
    </div>
  );
};

export default AwardsByType;
