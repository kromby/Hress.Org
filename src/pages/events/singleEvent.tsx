import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { Post } from "../../components";
import { useEvent } from "../../hooks/useEvent";
import { useSignOutOnUnauthorized } from "../../hooks/useSignOutOnUnauthorized";
import { EventDetail } from "../../types/event";
import EventChat from "./components/eventChat";
import EventMeta from "./components/eventMeta";
import EventRsvps from "./components/eventRsvps";
import { classifyEventLink, formatEventFullDate } from "./utils/eventDisplay";
import { getEventErrorMessage, parseEventId } from "./utils/eventForm";
import "./events.css";

const EventLinkButton = ({ link }: { link?: string | null }) => {
  const classified = classifyEventLink(link);
  if (!classified) {
    return null;
  }
  return (
    <li>
      {classified.kind === "external" ? (
        <a
          href={classified.href}
          target="_blank"
          rel="noopener noreferrer"
          className="button"
        >
          Opna hlekk
        </a>
      ) : (
        <Link to={classified.href} className="button">
          Opna hlekk
        </Link>
      )}
    </li>
  );
};

const EventBody = ({ event }: { event: EventDetail }) => (
  <>
    {event.description ? (
      <p className="event-description">{event.description}</p>
    ) : null}
    <dl className="event-facts">
      <dt>Hvenær</dt>
      <dd>{formatEventFullDate(event)}</dd>
      {event.location ? (
        <>
          <dt>Hvar</dt>
          <dd>{event.location}</dd>
        </>
      ) : null}
      {event.connectedTo ? (
        <>
          <dt>Tengist</dt>
          <dd>
            <Link to={event.connectedTo.href}>{event.connectedTo.name}</Link>
          </dd>
        </>
      ) : null}
    </dl>
  </>
);

const EventActions = ({ event }: { event: EventDetail }) => (
  <ul className="actions event-actions">
    <EventLinkButton link={event.link} />
    <li>
      <Link to={`/events/${event.id}/edit`} className="button">
        Breyta
      </Link>
    </li>
  </ul>
);

const SingleEvent = ({ now }: { now?: Date }) => {
  const { eventId, isInvalid } = parseEventId(useParams().id);
  const {
    data: event,
    isLoading,
    error,
  } = useEvent(isInvalid ? undefined : eventId);
  useSignOutOnUnauthorized(error);

  useEffect(() => {
    document.title = `${event?.name ?? "Viðburður"} | Hress.Org`;
  }, [event?.name]);

  if (isLoading) {
    return (
      <div id="main">
        <Post title="Viðburður" body={<p>Sæki viðburð...</p>} />
      </div>
    );
  }

  if (!event) {
    const message = error
      ? getEventErrorMessage(error)
      : "Viðburður fannst ekki.";
    return (
      <div id="main">
        <Post title="Viðburður" body={<p>{message}</p>} />
      </div>
    );
  }

  return (
    <div id="main">
      <Post
        title={event.name}
        description={event.location}
        meta={<EventMeta event={event} now={now} />}
        body={<EventBody event={event} />}
        actions={<EventActions event={event} />}
      />
      {/* The keys keep a save for one event from ending up on another. */}
      <EventRsvps key={`rsvps-${event.id}`} event={event} now={now} />
      <EventChat key={`chat-${event.id}`} event={event} />
    </div>
  );
};

export default SingleEvent;
