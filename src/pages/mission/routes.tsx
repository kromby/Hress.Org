import { Navigate, Route, useSearchParams } from "react-router-dom";
import Missions from ".";
import SingleMission from "./singleMission";

const useOldId = () => {
  const [params] = useSearchParams();
  return params.get("id") ?? params.get("Id");
};

/** Sends an address from the old site, such as /Mission/?Id=4821, to /mission/4821. */
const OldAddress = () => {
  const id = useOldId() ?? "";
  return (
    <Navigate to={/^\d+$/.test(id) ? `/mission/${id}` : "/mission"} replace />
  );
};

// The old site used the same address for the list and a single visit.
const ListOrOldAddress = () =>
  useOldId() === null ? <Missions /> : <OldAddress />;

export const missionRoutes = (
  <Route path="mission">
    <Route path="" element={<ListOrOldAddress />} />
    <Route path="default.aspx" element={<OldAddress />} />
    <Route path=":id" element={<SingleMission />} />
  </Route>
);
