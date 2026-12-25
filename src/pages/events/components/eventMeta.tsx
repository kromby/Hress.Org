import { EventItem } from "../../../types/event";
import {
  formatEventDayLabel,
  formatEventTime,
  parseWallClockDate,
} from "../utils/eventDisplay";

/** The day and time in the corner of an event's card. */
const EventMeta = ({ event, now }: { event: EventItem; now?: Date }) => {
  const parsed = parseWallClockDate(event.date);
  if (!parsed) {
    return null;
  }
  const time = formatEventTime(event);

  return (
    <>
      <time className="published" dateTime={parsed.dayKey}>
        {formatEventDayLabel(parsed, now).label}
      </time>
      {time ? <span className="published">kl. {time}</span> : null}
    </>
  );
};

export default EventMeta;
