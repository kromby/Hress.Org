import { useEffect, useRef, useState } from "react";
import axios from "axios";
import config from "react-global-configuration";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Post } from "../../components";
import { useAuth } from "../../context/auth";
import { completeLogin } from "../../utils/authService";

// Only the message: an axios error also holds the request headers, with the token.
const logError = (e: unknown) =>
  console.error("[LoginCallback]", e instanceof Error ? e.message : e);

/** Users who owe money land on their profile, as after the old login. */
const owesMoney = async (token: string) => {
  try {
    const response = await axios.get(
      `${config.get("apiPath")}/api/users/0/balancesheet`,
      { headers: { "X-Custom-Authorization": `token ${token}` } }
    );
    return response.data.balance > 0;
  } catch (e) {
    logError(e);
    return false;
  }
};

/** The auth service sends the browser back here after login. */
const LoginCallback = () => {
  const { setAuthTokens } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isError, setIsError] = useState(false);
  const started = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    // The code works once, so never send it twice.
    if (started.current) return;
    started.current = true;

    const finish = async () => {
      try {
        const { token, returnPath } = await completeLogin(location.search);
        const target = (await owesMoney(token)) ? "/profile" : returnPath;
        // viaAuthService: log out and change password must also go through the auth service.
        setAuthTokens({ token, viaAuthService: true });
        // Leave users alone who went to another page while waiting.
        if (mounted.current) navigate(target, { replace: true });
      } catch (e) {
        logError(e);
        if (mounted.current) setIsError(true);
      }
    };
    finish();
  }, [location, navigate, setAuthTokens]);

  return (
    <div id="main">
      <section>
        <Post
          title="Innskráning"
          body={
            isError ? (
              <p role="alert">
                Innskráning tókst ekki.{" "}
                <Link to="/login?new=1">Reyna aftur</Link>
              </p>
            ) : (
              <p role="status">Augnablik…</p>
            )
          }
        />
      </section>
    </div>
  );
};

export default LoginCallback;
