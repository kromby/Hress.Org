import { Navigate, useSearchParams } from "react-router-dom";

/** Sends /Gang/Single.aspx?id=2630 from the old site to /gang/2630. */
const OldAddress = () => {
  const [params] = useSearchParams();
  const id = params.get("id") ?? params.get("Id") ?? "";

  return <Navigate to={/^\d+$/.test(id) ? `/gang/${id}` : "/gang"} replace />;
};

export default OldAddress;
