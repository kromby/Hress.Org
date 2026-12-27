import { Navigate, Route, useSearchParams } from "react-router-dom";
import HressGames from ".";
import Challenge from "./challenge";
import { parseId } from "./utils";

const useOldId = () => {
  const [params] = useSearchParams();
  return params.get("id") ?? params.get("Id");
};

/** Sends an address from the old site, such as /HressGames/?Id=5138, to /hressgames/5138. */
const OldAddress = ({ path = "/hressgames" }: { path?: string }) => {
  const id = parseId(useOldId());
  return (
    <Navigate to={id === undefined ? "/hressgames" : `${path}/${id}`} replace />
  );
};

// The old site used the same address for the newest one and any other.
const LatestOrOldAddress = () =>
  useOldId() === null ? <HressGames /> : <OldAddress />;

export const hressGameRoutes = (
  <Route path="hressgames">
    <Route path="" element={<LatestOrOldAddress />} />
    <Route path="default.aspx" element={<OldAddress />} />
    <Route
      path="challenge.aspx"
      element={<OldAddress path="/hressgames/challenges" />}
    />
    <Route path=":id" element={<HressGames />} />
    <Route path="challenges/:id" element={<Challenge />} />
  </Route>
);
