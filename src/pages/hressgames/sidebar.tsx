import { Link, useLocation } from "react-router-dom";
import { Intro } from "../../components";
import {
  useHressGameChallenges,
  useHressGames,
} from "../../hooks/useHressGames";
import "./hressgames.css";

interface LinkListProps {
  title: string;
  links: { to: string; text: string }[];
  /** The address of the open page. */
  current?: string;
  className?: string;
}

const LinkList = ({ title, links, current, className = "" }: LinkListProps) =>
  links.length > 0 ? (
    <section>
      <h3>{title}</h3>
      <ul className={`hressgame-links ${className}`}>
        {links.map(({ to, text }) => (
          <li key={to}>
            <Link to={to} aria-current={to === current ? "page" : undefined}>
              {text}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  ) : null;

/** All years and challenges, with the open one marked. */
const HressGameSidebar = () => {
  const { data: games = [] } = useHressGames();
  const { data: challenges = [] } = useHressGameChallenges();
  const path = useLocation().pathname.toLowerCase().replace(/\/$/, "");

  const years = games.map(({ id, number }) => ({
    to: `/hressgames/${id}`,
    text: String(number),
  }));

  return (
    <section id="sidebar">
      <Intro
        logo="/logo.png"
        title="Hress.Org"
        description="þar sem hressleikinn býr"
      />
      <LinkList
        title="Hressleikar"
        links={years}
        // The newest year is shown when there is none in the address.
        current={path === "/hressgames" ? years[0]?.to : path}
        className="hressgame-years"
      />
      <LinkList
        title="Þrautir"
        links={challenges.map(({ id, name }) => ({
          to: `/hressgames/challenges/${id}`,
          text: name ?? "Óþekkt",
        }))}
        current={path}
      />
    </section>
  );
};

export default HressGameSidebar;
