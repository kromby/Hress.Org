import { Route } from "react-router-dom";
import LegacyFrame from "../frame/legacyFrame";
import Gang from ".";
import Member from "./member";
import OldAddress from "./oldAddress";

export const gangRoutes = (
  <Route path="gang">
    <Route path="" element={<Gang />} />
    <Route path="single.aspx" element={<OldAddress />} />
    {/* Profiles are still edited on the old site. */}
    <Route path="profile/*" element={<LegacyFrame />} />
    <Route path=":id" element={<Member />} />
  </Route>
);
