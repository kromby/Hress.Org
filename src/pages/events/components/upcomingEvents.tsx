import { ReactNode } from "react";
import "../../../components/post.css";
import { useEvents } from "../../../hooks/useEvents";
import { EventItem } from "../../../types/event";
import { parseWallClockDate } from "../utils/eventDisplay";
import EventList from "./eventList";
import "./upcomingEvents.css";

export interface UpcomingEventsProps {
  includeNotShown?: boolean;
  title?: string;
  now?: Date;
  renderEventAction?: (event: EventItem) => ReactNode;
}

const UpcomingEvents = ({
  includeNotShown = false,
  title = "Á döfinni",
  now,
  renderEventAction,
}: UpcomingEventsProps) => {
  const { data: events, isError } = useEvents({ includeNotShown });

  if (isError || !events || events.length === 0) {
    return null;
  }

  if (!events.some((event) => parseWallClockDate(event.date) !== null)) {
    return null;
  }

  return (
    <article
      className="mini-post upcoming-events"
      data-testid="upcoming-events"
    >
      <header>
        <h3>{title}</h3>
        <EventList
          events={events}
          now={now}
          renderEventAction={renderEventAction}
        />
      </header>
    </article>
  );
};

export default UpcomingEvents;
