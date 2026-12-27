import { Navigate, useLocation } from "react-router-dom";

// Sends the user to the login page, which sends them back here afterwards
// (src/pages/frame/login.js reads `location.state.from`), like the album pages.
const LoginRedirect = () => {
  const location = useLocation();

  const from = location.pathname + location.search + location.hash;

  return <Navigate to="/login" state={{ from }} replace />;
};

export default LoginRedirect;
