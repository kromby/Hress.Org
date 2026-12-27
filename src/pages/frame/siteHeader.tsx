import { Link } from "react-router-dom";
import Navigation from "./navigation";
import NotificationBell from "./notificationBell";

type Props = { toggleMenu: () => void };

const HeaderButtons = ({ toggleMenu }: Props) => (
  <nav className="main">
    <ul>
      <NotificationBell />
      <li className="search">
        <a className="fa-search" href="#search" onClick={() => toggleMenu()}>
          Search
        </a>
        {/* <form id="search" method="get" action="#">
                      <input type="text" name="query" placeholder="Search" />
                    </form> */}
      </li>
      <li className="menu">
        <a className="fa-bars" href="#menu" onClick={() => toggleMenu()}>
          Menu
        </a>
      </li>
    </ul>
  </nav>
);

const SiteHeader = ({ toggleMenu }: Props) => (
  <header id="header">
    <h1>
      <Link to="/">Hress.Org</Link>
    </h1>
    <Navigation />
    <HeaderButtons toggleMenu={toggleMenu} />
  </header>
);

export default SiteHeader;
