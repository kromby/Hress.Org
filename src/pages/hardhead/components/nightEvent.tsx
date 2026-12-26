import { Link } from "react-router-dom";
import { useConnectedEvent } from "../../../hooks/useEventConnections";
import { newConnectedEventPath } from "../../events/utils/eventConnection";

const isOver = (date: Date) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return date < today;
};

interface NightEventProps {
  id: number;
  // Null when the date that is typed isn't valid.
  date: Date | null;
  hasUnsavedChanges: boolean;
}

/** Links to the event of a Hardhead night, or to creating one if the night isn't over. */
const NightEvent = ({ id, date, hasUnsavedChanges }: NightEventProps) => {
  const { data: event, isLoading, isError } = useConnectedEvent(id);

  if (isLoading || (!event && date && isOver(date))) {
    return null;
  }

  const renderContent = () => {
    if (event) {
      return <Link to={`/events/${event.id}`}>{event.name}</Link>;
    }
    if (isError) {
      return "Ekki tókst að sækja viðburð kvöldsins.";
    }
    // The event is filled in with the saved night, and leaving the page would lose the changes.
    if (hasUnsavedChanges || !date) {
      return "Vistaðu kvöldið til að geta skráð viðburð.";
    }
    return (
      <Link
        to={newConnectedEventPath({ type: "hardhead", id })}
        className="button"
      >
        Skrá viðburð
      </Link>
    );
  };

  return (
    <section>
      <h3>Viðburður</h3>
      <p>{renderContent()}</p>
    </section>
  );
};

export default NightEvent;
