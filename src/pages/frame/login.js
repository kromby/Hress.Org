import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/auth";
import { localPath } from "../../utils/authService";
import StartLogin from "./startLogin";

/** Login happens on the auth service. Users who are already logged in go back to where they came from. */
function LoginPage() {
  const { authTokens } = useAuth();
  const location = useLocation();

  return authTokens === undefined ? (
    <StartLogin />
  ) : (
    <Navigate to={localPath(location.state?.from)} replace />
  );
}

export default LoginPage;
