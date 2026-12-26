import { Route } from "react-router-dom";
import RequireLogin from "../beer/RequireLogin";
import LegacyFrame from "../frame/legacyFrame";
import Gang from ".";
import Member from "./member";
import OldAddress from "./oldAddress";

export const gangRoutes = (
  <Route path="gang">
    <Route
      path=""
      element={
        <RequireLogin>
          <Gang />
        </RequireLogin>
      }
    />
    {/* Not behind the login itself, because the login page would drop the ID. */}
    <Route path="single.aspx" element={<OldAddress />} />
    {/* Profiles are still edited on the old site. */}
    <Route path="profile/*" element={<LegacyFrame />} />
    <Route
      path=":id"
      element={
        <RequireLogin>
          <Member />
        </RequireLogin>
      }
    />
  </Route>
);
