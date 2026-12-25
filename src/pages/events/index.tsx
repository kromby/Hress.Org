import { useEffect } from "react";
import { Link } from "react-router-dom";
import { Post } from "../../components";
import { useEvents } from "../../hooks/useEvents";
import { useSignOutOnUnauthorized } from "../../hooks/useSignOutOnUnauthorized";
import EventMeta from "./components/eventMeta";
import { sortEventsByDate } from "./utils/eventDisplay";
import "./events.css";

const Message = ({ text }: { text: string }) => (
  <Post title="Á næstunni" body={<p>{text}</p>} />
);

const Events = ({ now }: { now?: Date }) => {
  const { data, isLoading, error } = useEvents({ includeNotShown: true });
  useSignOutOnUnauthorized(error);

  useEffect(() => {
    document.title = "Á næstunni | Hress.Org";
  }, []);

  if (isLoading) {
    return (
      <div id="main">
        <Message text="Sæki viðburði..." />
      </div>
    );
  }

  const events = sortEventsByDate(data ?? []).map(({ event }) => event);

  return (
    <div id="main">
      {error ? <Message text="Ekki tókst að sækja viðburði." /> : null}
      {!error && events.length === 0 ? (
        <Message text="Engir komandi viðburðir." />
      ) : null}
      {events.map((event) => (
        <Post
          key={event.id}
          href={`/events/${event.id}`}
          title={event.name}
          description={event.location}
          meta={<EventMeta event={event} now={now} />}
          body={
            event.description ? (
              <p className="event-description event-description--short">
                {event.description}
              </p>
            ) : null
          }
        />
      ))}
      <ul className="actions">
        <li>
          <Link to="/events/new" className="button large">
            Skrá viðburð
          </Link>
        </li>
      </ul>
    </div>
  );
};

export default Events;
