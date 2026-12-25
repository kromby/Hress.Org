import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Post } from "../../components";
import { createLoginUrl } from "../../utils/authService";
import { redirectToLogin } from "../../utils/redirect";

/** Sends the browser to the auth service's login page. */
const StartLogin = () => {
  const location = useLocation();
  const [isError, setIsError] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    createLoginUrl(location.state?.from)
      .then(redirectToLogin)
      .catch((e) => {
        console.error("[StartLogin]", e);
        setIsError(true);
      });
  }, [location]);

  return (
    <div id="main">
      <section>
        <Post
          title="Innskráning"
          body={
            <p role="status">
              {isError
                ? "Innskráning tókst ekki. Reyndu aftur eftir smástund."
                : "Augnablik…"}
            </p>
          }
        />
      </section>
    </div>
  );
};

export default StartLogin;
