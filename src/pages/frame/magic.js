import { useEffect, useRef } from "react";
import axios from "axios";
import config from "react-global-configuration";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/auth";
import { localPath } from "../../utils/authService";

/** The old site sends its users here with a code that logs them in. */
function Magic() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setAuthTokens } = useAuth();
  const started = useRef(false);

  useEffect(() => {
    // The code works once, so never send it twice.
    if (started.current) return;
    started.current = true;

    const logIn = async () => {
      const query = new URLSearchParams(location.search);
      try {
        const response = await axios.post(
          `${config.get("authPath")}/api/authenticate`,
          { code: query.get("code") }
        );
        setAuthTokens({ token: response.data });
        navigate(localPath(query.get("path")), { replace: true });
      } catch (e) {
        console.error("[Magic]", e.message);
        setAuthTokens();
        navigate("/", { replace: true });
      }
    };
    logIn();
  }, [location, navigate, setAuthTokens]);

  return <div />;
}

export default Magic;
