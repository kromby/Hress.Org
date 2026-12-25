import { Link } from "react-router-dom";
import "../../../components/post.css";
import { EventItem } from "../../../types/event";
import { parseWallClockDate } from "../utils/eventDisplay";
import EventList from "./eventList";
import "./upcomingEvents.css";

export interface ManageEventsListProps {
  events?: EventItem[];
  isLoading: boolean;
  isError: boolean;
  currentEventId?: number;
  /** Hides the links to other events, so that leaving can't hide whether the save worked. */
  isSaving?: boolean;
  now?: Date;
}

const ManageEventsList = ({
  events,
  isLoading,
  isError,
  currentEventId,
  isSaving = false,
  now,
}: ManageEventsListProps) => {
  const validEvents = (events ?? []).filter(
    (event) => parseWallClockDate(event.date) !== null
  );

  const renderContent = () => {
    if (isLoading) {
      return <p className="event-edit-list-message">Sæki viðburði...</p>;
    }
    if (isError) {
      return (
        <p className="event-edit-list-message error" role="alert">
          Ekki tókst að sækja viðburði.
        </p>
      );
    }
    if (validEvents.length === 0) {
      return (
        <p className="event-edit-list-message">Engir komandi viðburðir.</p>
      );
    }
    return (
      <EventList
        events={validEvents}
        now={now}
        renderEventAction={
          isSaving
            ? undefined
            : (event) => (
                <Link
                  to={`/events/${event.id}/edit`}
                  aria-label={`Breyta ${event.name}`}
                  aria-current={
                    event.id === currentEventId ? "page" : undefined
                  }
                  className={
                    event.id === currentEventId
                      ? "event-edit-list-link event-edit-list-link--active"
                      : "event-edit-list-link"
                  }
                >
                  Breyta
                </Link>
              )
        }
      />
    );
  };

  return (
    <article
      className="mini-post upcoming-events event-edit-list-card"
      data-testid="manage-events-list"
    >
      <header>
        <div className="event-edit-list-header">
          <h3>Á döfinni</h3>
          {currentEventId !== undefined && !isSaving ? (
            <Link to="/events/new" className="event-edit-new-link">
              Nýr viðburður
            </Link>
          ) : null}
        </div>
        {renderContent()}
      </header>
    </article>
  );
};

export default ManageEventsList;
