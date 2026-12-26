import { Link } from "react-router-dom";
import { useConnectedEvent } from "../../../hooks/useEventConnections";

/** Links a Hardhead night or dinner party to its event. Shows nothing when logged out or when there is none. */
const ConnectedEvent = ({ id }: { id: number }) => {
  const { data: event } = useConnectedEvent(id);
  if (!event) {
    return null;
  }

  return (
    <p>
      Viðburður: <Link to={`/events/${event.id}`}>{event.name}</Link>
    </p>
  );
};

export default ConnectedEvent;
