import "../../../components/post.css";
import { useEvents } from "../../../hooks/useEvents";
import { parseWallClockDate } from "../utils/eventDisplay";
import EventList from "./eventList";
import "./upcomingEvents.css";

export interface UpcomingEventsProps {
  now?: Date;
}

const UpcomingEvents = ({ now }: UpcomingEventsProps) => {
  const { data: events, isError } = useEvents();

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
        <h3>Á döfinni</h3>
        <EventList events={events} now={now} />
      </header>
    </article>
  );
};

export default UpcomingEvents;
