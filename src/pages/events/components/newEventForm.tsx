import { useSearchParams } from "react-router-dom";
import { useConnectionOptions } from "../../../hooks/useEventConnections";
import {
  chooseConnection,
  CONNECT_PARAM,
  connectionKey,
  NOTHING_FILLED,
} from "../utils/eventConnection";
import { createEmptyEventFormValues } from "../utils/eventForm";
import EventForm, { EventFormProps } from "./eventForm";

/** The form for a new event. It's filled in when the address says what to connect the event to. */
const NewEventForm = (
  props: Pick<
    EventFormProps,
    "isPending" | "onSave" | "onSavedNavigate" | "onUnauthorized"
  >
) => {
  const [searchParams] = useSearchParams();
  const key = searchParams.get(CONNECT_PARAM);
  const { data: options, isLoading } = useConnectionOptions();

  if (key && isLoading) {
    return <p>Sæki kvöldið...</p>;
  }

  // Missing if it has got an event in the meantime. Then the form is empty.
  const night = options?.find((option) => connectionKey(option) === key);
  const start = night
    ? chooseConnection(
        { ...createEmptyEventFormValues(), name: night.name },
        NOTHING_FILLED,
        night
      )
    : undefined;

  return (
    <EventForm
      {...props}
      key={key}
      mode="create"
      initialValues={start?.values}
      initiallyFilled={start?.filled}
    />
  );
};

export default NewEventForm;
