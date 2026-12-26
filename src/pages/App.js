import * as Sentry from "@sentry/react";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { BrowserRouter, Link, Routes, Route } from "react-router-dom";
import jwt from "jsonwebtoken";
import ReactGA from "react-ga4";

import { AuthContext } from "./../context/auth";
import Hardhead from "./hardhead";
import HardheadSidebar from "./hardhead/sidebar";
import Awards from "./hardhead/awards";
import Rules from "./hardhead/rules";
import Statistics from "./hardhead/statistics";
import LoginGate from "./frame/loginGate";
import Menu from "./frame/menu";
import HardheadEdit from "./hardhead/hardheadEdit";
import Election from "./hardhead/awards/election";
import AwardsSidebar from "./hardhead/awards/awardsSidebar";
import AwardsByYear from "./hardhead/awards/awardsByYear";
import AwardsByType from "./hardhead/awards/awardByType";
import HHUsers from "./hardhead/hhusers";
import HHUserSidebar from "./hardhead/hhusers/hhUserSidebar";
import Nominations from "./hardhead/awards/nominations";
import LegacyFrame from "./frame/legacyFrame";
// import LegacyRedirect from "./frame/legacyRedirect";
import Navigation from "./frame/navigation";
import News from "./news";
import MainSidebar from "./news/mainSidebar";
import SingleNews from "./news/singleNews";
import HistoryNews from "./news/history";
import MyNews from "./news/myNews";
import NewsEdit from "./news/newsEdit";
import EventEdit from "./events/eventEdit";
import Events from "./events";
import SingleEvent from "./events/singleEvent";
import Chats from "./chat";
import NewChat from "./chat/newChat";
import SingleChat from "./chat/singleChat";
import ChatSidebar from "./chat/sidebar";
import HistorySidebar from "./news/historySidebar";
import DinnerParties from "./dinnerparties";
import DinnerParty from "./dinnerparties/dinnerparty";
import Profile from "./profile";
import Albums from "./albums";
import Album from "./albums/album";
import AlbumEdit from "./albums/albumEdit";
import RuleChange from "./hardhead/rules/change";
import DinnerPartySidebar from "./dinnerparties/sidebar";
import MovieList from "./hardhead/list";
import AlbumImageUpload from "./albums/albumImageUpload";
import RequireLogin from "./beer/RequireLogin";
import BeerHome from "./beer";
import BeerPage from "./beer/beer";
import LeaderboardPage from "./beer/leaderboard";
import MyRatingsPage from "./beer/myRatings";
import RegisterBeerPage from "./beer/register";
import BeerSidebar from "./beer/components/BeerSidebar";
import NotificationsPage from "./notifications";
import NotificationBell from "./frame/notificationBell";
import { clearNotificationCache } from "./notifications/clearNotificationCache";
import { clearEventsCache } from "../hooks/useEvents";
import { useApiToken } from "../hooks/useApiToken";
import { useLoginEnded } from "../hooks/useLoginEnded";
import { clearChatsCache } from "../hooks/useChatThreads";

function App() {
  const queryClient = useQueryClient();
  const [authTokens, setAuthTokens] = useState();
  const [data, setData] = useState({ showMenu: false });
  const TRACKING_ID = "G-Z6HJ4VPZTN";

  const setTokens = (tokenData) => {
    // Every token change (sign-in, sign-out, rejected token) starts from an empty notification, events and chat cache.
    clearNotificationCache(queryClient);
    clearEventsCache(queryClient);
    clearChatsCache(queryClient);
    if (tokenData) {
      localStorage.setItem("tokens", JSON.stringify(tokenData));
      const decodedToken = jwt.decode(tokenData.token, { complete: true });
      localStorage.setItem("userID", decodedToken.payload.sub);
      Sentry.setUser({ id: decodedToken.payload.sub });
      setAuthTokens(tokenData);
    } else {
      setAuthTokens();
      localStorage.removeItem("tokens");
    }
  };

  useApiToken(authTokens?.token);
  useLoginEnded(setAuthTokens, () => {
    clearNotificationCache(queryClient);
    clearEventsCache(queryClient);
    clearChatsCache(queryClient);
  });

  const setGoogleAnalytics = () => {
    ReactGA.initialize(TRACKING_ID);
    ReactGA.send("pageview");
  };

  const checkExistingTokens = () => {
    if (authTokens === undefined) {
      const existingTokens = JSON.parse(localStorage.getItem("tokens"));
      if (existingTokens !== undefined && existingTokens !== null) {
        if (existingTokens.token === null) {
          localStorage.removeItem("tokens");
          return;
        }

        const decodedToken = jwt.decode(existingTokens.token, {
          complete: true,
        });
        const dateNow = new Date();
        if (decodedToken.payload.exp * 1000 < dateNow.getTime() + 1) {
          localStorage.removeItem("tokens");
        } else {
          localStorage.setItem("userID", decodedToken.payload.sub);
          setAuthTokens(existingTokens);
        }
      }
    }
  };

  setGoogleAnalytics();

  checkExistingTokens();

  const toggleMenu = () => {
    const visible = !data.showMenu;

    if (visible) setData({ showMenu: visible, class: "is-menu-visible" });
    else setData({ showMenu: visible, class: "" });
  };

  return (
    <AuthContext.Provider value={{ authTokens, setAuthTokens: setTokens }}>
      <div className={authTokens && data.class}>
        <BrowserRouter>
          <LoginGate>
            <div id="wrapper">
              <header id="header">
                <h1>
                  <Link to="/">Hress.Org</Link>
                </h1>
                <Navigation />
                <nav className="main">
                  <ul>
                    <NotificationBell />
                    <li className="search" onClick={() => toggleMenu()}>
                      <a className="fa-search" href="#search">
                        Search
                      </a>
                      {/* <form id="search" method="get" action="#">
                      <input type="text" name="query" placeholder="Search" />
                    </form> */}
                    </li>
                    <li className="menu" onClick={() => toggleMenu()}>
                      <a className="fa-bars" href="#menu">
                        Menu
                      </a>
                    </li>
                  </ul>
                </nav>
              </header>

              {/* Main section */}
              <Routes>
                <Route path="/" element={<News />} />
                <Route path="album">
                  <Route path="" element={<Albums />} />
                  <Route path="edit" element={<AlbumEdit />} />
                  <Route path=":id" element={<Album />}>
                    <Route path="edit" element={<AlbumEdit />} />
                  </Route>
                  <Route path=":id/upload" element={<AlbumImageUpload />} />
                </Route>
                <Route path="hardhead">
                  <Route path="" element={<Hardhead />} />
                  <Route path=":hardheadID" element={<Hardhead />} />
                  <Route path=":hardheadID/edit" element={<HardheadEdit />} />
                  <Route path="awards">
                    <Route path="" element={<Awards />} />
                    <Route path=":id" element={<AwardsByType />} />
                    <Route path="election" element={<Election />} />
                    <Route path="nominations" element={<Nominations />} />
                    <Route path="year">
                      <Route path=":id" element={<AwardsByYear />} />
                    </Route>
                  </Route>
                  <Route path="list" element={<MovieList />} />
                  <Route path="rules">
                    <Route path="" element={<Rules />} />
                    <Route path="change" element={<RuleChange />} />
                  </Route>
                  <Route path="stats" element={<Statistics />} />
                  <Route path="users">
                    <Route path=":id" element={<HHUsers />} />
                  </Route>
                  <Route path="films.aspx" element={<LegacyFrame />} />
                  <Route path="defaultold.aspx" element={<LegacyFrame />} />
                </Route>
                <Route path="beer">
                  <Route
                    path=""
                    element={
                      <RequireLogin>
                        <BeerHome />
                      </RequireLogin>
                    }
                  />
                  <Route
                    path="register"
                    element={
                      <RequireLogin>
                        <RegisterBeerPage />
                      </RequireLogin>
                    }
                  />
                  <Route
                    path="leaderboard"
                    element={
                      <RequireLogin>
                        <LeaderboardPage />
                      </RequireLogin>
                    }
                  />
                  <Route
                    path="my-ratings"
                    element={
                      <RequireLogin>
                        <MyRatingsPage />
                      </RequireLogin>
                    }
                  />
                  <Route
                    path=":beerID"
                    element={
                      <RequireLogin>
                        <BeerPage />
                      </RequireLogin>
                    }
                  />
                </Route>
                <Route
                  path="notifications"
                  element={
                    <RequireLogin>
                      <NotificationsPage />
                    </RequireLogin>
                  }
                />
                <Route path="chat">
                  <Route
                    path=""
                    element={
                      <RequireLogin>
                        <Chats />
                      </RequireLogin>
                    }
                  />
                  <Route
                    path="new"
                    element={
                      <RequireLogin>
                        <NewChat />
                      </RequireLogin>
                    }
                  />
                  {/* "Spurðu Ingvar" and "Svara Ingvar" are still on the old site. */}
                  <Route path="askingvar/*" element={<LegacyFrame />} />
                  <Route
                    path=":id"
                    element={
                      <RequireLogin>
                        <SingleChat />
                      </RequireLogin>
                    }
                  />
                </Route>
                <Route path="comic" element={<LegacyFrame />} />
                <Route path="default">
                  <Route path="*" element={<LegacyFrame />} />
                </Route>
                <Route path="feed" element={<LegacyFrame />} />
                <Route path="foodandredwine" element={<LegacyFrame />} />
                <Route path="dinnerparties">
                  <Route path="" element={<DinnerParties />} />
                  <Route path=":id" element={<DinnerParty />} />
                  {/* <Route path="dinnerparties/courses/:typeID" element={<Election2022/>} /> */}
                </Route>
                <Route path="gang" element={<LegacyFrame />} />
                <Route path="hressgames" element={<LegacyFrame />} />
                <Route path="mission" element={<LegacyFrame />} />
                <Route path="events">
                  <Route
                    path=""
                    element={
                      <RequireLogin>
                        <Events />
                      </RequireLogin>
                    }
                  />
                  <Route
                    path=":id"
                    element={
                      <RequireLogin>
                        <SingleEvent />
                      </RequireLogin>
                    }
                  />
                  <Route path="new" element={<EventEdit />} />
                  <Route path=":id/edit" element={<EventEdit />} />
                </Route>
                <Route path="news">
                  <Route path="mine" element={<MyNews />} />
                  <Route path="new" element={<NewsEdit />} />
                  <Route path=":id/edit" element={<NewsEdit />} />
                  <Route path=":id" element={<SingleNews />} />
                  <Route path="history" element={<HistoryNews />} />
                </Route>
                <Route path="profile">
                  <Route path="" element={<Profile />} />
                </Route>
                <Route path="yearly" element={<LegacyFrame />} />
              </Routes>

              {/* Sidebar */}
              <Routes>
                <Route path="/" element={<MainSidebar />} />
                <Route path="beer" element={<BeerSidebar />} />
                <Route path="chat/*" element={authTokens && <ChatSidebar />} />
                <Route path="chat/askingvar/*" element={null} />
                <Route path="dinnerparties" element={<DinnerPartySidebar />} />
                <Route path="hardhead" element={<HardheadSidebar />} />
                <Route path="hardhead/awards" element={<AwardsSidebar />} />
                <Route path="hardhead/users/:id" element={<HHUserSidebar />} />
                <Route path="news/history" element={<HistorySidebar />} />
              </Routes>
            </div>
            <Menu visible={data.showMenu} onClick={() => toggleMenu()} />
          </LoginGate>
        </BrowserRouter>
      </div>
    </AuthContext.Provider>
  );
}

export default App;
