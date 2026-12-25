import { Link } from "react-router-dom";
import "../../../components/post.css";
import { useEvents } from "../../../hooks/useEvents";
import {
  DatedEvent,
  formatEventCountdown,
  formatEventDate,
  formatEventShortDate,
  formatEventTime,
  sortEventsByDate,
} from "../utils/eventDisplay";
import "./upcomingEvents.css";

export interface UpcomingEventsProps {
  now?: Date;
}

const NextEvent = ({
  event,
  parsed,
  now,
}: DatedEvent & UpcomingEventsProps) => {
  const date = formatEventDate(parsed);
  const time = formatEventTime(event);

  return (
    <li className="next-events-first">
      <span className="next-events-countdown">
        {formatEventCountdown(parsed, now)}
      </span>
      <Link to={`/events/${event.id}`}>{event.name}</Link>
      <span>{time ? `${date} kl. ${time}` : date}</span>
      {event.location ? (
        <span className="next-events-location">{event.location}</span>
      ) : null}
    </li>
  );
};

const UpcomingEvents = ({ now }: UpcomingEventsProps) => {
  const { data, isError } = useEvents();
  const [next, ...later] = sortEventsByDate(data ?? []);

  if (isError || !next) {
    return null;
  }

  return (
    <article className="mini-post next-events" data-testid="upcoming-events">
      <header>
        <h3>
          <Link to="/events">Á næstunni</Link>
        </h3>
        <ul className="next-events-list">
          <NextEvent event={next.event} parsed={next.parsed} now={now} />
          {later.map(({ event, parsed }) => (
            <li key={event.id} className="next-events-row">
              <span>{formatEventShortDate(parsed)}</span>
              <Link to={`/events/${event.id}`}>{event.name}</Link>
            </li>
          ))}
        </ul>
        <Link to="/events" className="next-events-all">
          Allir viðburðir
        </Link>
      </header>
    </article>
  );
};

export default UpcomingEvents;
