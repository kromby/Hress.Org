import { useState } from "react";
import { Link } from "react-router-dom";
import { Mission } from "../../types/mission";
import MissionRating from "./missionRating";
import { sortMissions, SortKey } from "./sortMissions";
import "./mission.css";

const COLUMNS: { key: SortKey; title: string }[] = [
  { key: "number", title: "Nr." },
  { key: "location", title: "Vínbúð" },
  { key: "date", title: "Dagsetning" },
  { key: "commentCount", title: "Athugasemdir" },
  { key: "averageRating", title: "Einkunn" },
];

interface Sorting {
  key: SortKey;
  ascending: boolean;
}

const direction = ({ ascending }: Sorting) =>
  ascending ? "ascending" : "descending";

const MissionTable = ({ missions }: { missions: Mission[] }) => {
  const [sorting, setSorting] = useState<Sorting>({
    key: "number",
    ascending: false,
  });

  // Names start at A, everything else at the highest.
  const sortBy = (key: SortKey) =>
    setSorting((current) => ({
      key,
      ascending: current.key === key ? !current.ascending : key === "location",
    }));

  return (
    <div className="table-wrapper">
      <table className="mission-table" aria-label="Önnur mission">
        <thead>
          <tr>
            {COLUMNS.map(({ key, title }) => {
              const sorted =
                sorting.key === key ? direction(sorting) : undefined;
              return (
                <th key={key} scope="col" aria-sort={sorted}>
                  <button
                    type="button"
                    className={`mission-sort ${sorted ?? ""}`}
                    onClick={() => sortBy(key)}
                  >
                    {title}
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {sortMissions(missions, sorting.key, sorting.ascending).map(
            (mission) => (
              <tr key={mission.id}>
                <td>{mission.number}</td>
                <td>
                  <Link to={`/mission/${mission.id}`}>
                    {mission.location ?? "Óþekkt"}
                  </Link>
                </td>
                <td className="mission-nowrap">{mission.dateString}</td>
                <td>{mission.commentCount ?? 0}</td>
                <td className="mission-nowrap">
                  <MissionRating rating={mission.averageRating} />
                </td>
              </tr>
            )
          )}
        </tbody>
      </table>
    </div>
  );
};

export default MissionTable;
