import { ReactNode } from "react";
import { matchPath, useLocation } from "react-router-dom";
import RequireLogin from "../beer/RequireLogin";
import Login from "./login";
import LoginCallback from "./loginCallback";
import Magic from "./magic";

// The only pages that open without login.
const LOGIN_PAGES = [
  { path: "/login", element: <Login /> },
  { path: "/login/magic", element: <Magic /> },
  { path: "/login/callback", element: <LoginCallback /> },
];

/** Shows the site to logged-in users only. Others see the login pages, and nothing of the site around them. */
const LoginGate = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  const loginPage = LOGIN_PAGES.find(({ path }) => matchPath(path, pathname));

  if (!loginPage) return <RequireLogin>{children}</RequireLogin>;

  return (
    <div id="wrapper">
      <header id="header">
        <h1>Hress.Org</h1>
      </header>
      {loginPage.element}
    </div>
  );
};

export default LoginGate;
