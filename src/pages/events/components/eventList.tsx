import { ReactNode } from "react";
import { EventItem } from "../../../types/event";
import { formatEventTime, groupEventsByDay } from "../utils/eventDisplay";
import "./eventList.css";

export interface EventListProps {
  events: EventItem[];
  now?: Date;
  renderEventAction?: (event: EventItem) => ReactNode;
}

const EventListRow = ({
  event,
  renderEventAction,
}: {
  event: EventItem;
  renderEventAction?: (event: EventItem) => ReactNode;
}) => {
  const time = formatEventTime(event);
  const description = event.description?.trim();
  const location = event.location?.trim();
  const action = renderEventAction ? renderEventAction(event) : null;

  return (
    <li className="upcoming-events-item">
      {time ? <span className="upcoming-events-time">{time}</span> : null}
      <span className="upcoming-events-details">
        <span>{event.name}</span>
        {description ? (
          <>
            {" "}
            <span className="upcoming-events-description">{description}</span>
          </>
        ) : null}
        {location ? (
          <span className="upcoming-events-location">({location})</span>
        ) : null}
      </span>
      {action ? <span className="upcoming-events-action">{action}</span> : null}
    </li>
  );
};

const EventList = ({ events, now, renderEventAction }: EventListProps) => {
  const groups = groupEventsByDay(events, now);
  if (groups.length === 0) {
    return null;
  }

  return (
    <div className="upcoming-events-groups">
      {groups.map((group) => (
        <section key={group.dayKey} className="upcoming-events-group">
          <h4 className="upcoming-events-day">
            {group.isToday ? <strong>{group.label}</strong> : group.label}
          </h4>
          <ul className="upcoming-events-list">
            {group.events.map((event) => (
              <EventListRow
                key={event.id}
                event={event}
                renderEventAction={renderEventAction}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
};

export default EventList;
