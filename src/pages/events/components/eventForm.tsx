import { FormEvent, useEffect, useRef, useState } from "react";
import { EventDetail, SaveEventRequest } from "../../../types/event";
import {
  ChosenConnection,
  chooseConnection,
  FilledFields,
  NOTHING_FILLED,
} from "../utils/eventConnection";
import {
  buildSaveEventRequest,
  createEmptyEventFormValues,
  EventFormErrors,
  EventFormValues,
  getEventErrorMessage,
  hasEventFormErrors,
  isUnauthorizedError,
  validateEventForm,
} from "../utils/eventForm";
import EventFields, { UpdateEventField } from "./eventFields";

export interface EventFormProps {
  mode: "create" | "edit";
  /** The event being changed. */
  eventId?: number;
  initialValues?: EventFormValues;
  /** Which of the initial values come from the night or party that a new event is connected to. */
  initiallyFilled?: FilledFields;
  isPending: boolean;
  onSave: (request: SaveEventRequest) => Promise<EventDetail>;
  onSavedNavigate: (saved: EventDetail) => void;
  /** Signs the user out, and sends them to login if they are still on this page. */
  onUnauthorized: (isStillHere: boolean) => void;
}

const getSubmitLabel = (
  mode: "create" | "edit",
  isPending: boolean
): string => {
  if (isPending) {
    return "Er að vista...";
  }
  return mode === "edit" ? "Vista breytingar" : "Vista";
};

const FormFooter = ({
  mode,
  isPending,
  saveError,
}: {
  mode: "create" | "edit";
  isPending: boolean;
  saveError: string | null;
}) => (
  <div className="col-12">
    {saveError ? (
      <div className="error" role="alert">
        Ekki tókst að vista viðburð: {saveError}
      </div>
    ) : null}
    <ul className="event-edit-actions">
      <li>
        <button className="button primary" type="submit">
          {getSubmitLabel(mode, isPending)}
        </button>
      </li>
    </ul>
  </div>
);

const EventForm = ({
  mode,
  eventId,
  initialValues,
  initiallyFilled = NOTHING_FILLED,
  isPending,
  onSave,
  onSavedNavigate,
  onUnauthorized,
}: EventFormProps) => {
  const [values, setValues] = useState<EventFormValues>(
    () => initialValues ?? createEmptyEventFormValues()
  );
  const [errors, setErrors] = useState<EventFormErrors>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  // isPending only flips after a re-render; this guards against a fast double submit.
  const submitting = useRef(false);
  const mounted = useRef(true);
  const timeInput = useRef<HTMLInputElement>(null);
  // What the chosen night or party filled in.
  const filledFields = useRef(initiallyFilled);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const updateField: UpdateEventField = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }));
    setSaveError(null);
    if (field in errors) {
      setErrors((current) =>
        current[field as keyof EventFormErrors]
          ? { ...current, [field]: undefined }
          : current
      );
    }
  };

  const updateConnection = (chosen: ChosenConnection | null) => {
    if (mode === "edit") {
      updateField("connectedTo", chosen);
      return;
    }

    const { values: next, filled } = chooseConnection(
      values,
      filledFields.current,
      chosen
    );
    // A half-filled time is only in the input itself, and would be lost.
    if (timeInput.current?.validity.badInput) {
      next.time = values.time;
      filled.time = "";
    }
    filledFields.current = filled;
    setValues(next);
    setSaveError(null);
    setErrors((current) => ({
      ...current,
      date: next.date === values.date ? current.date : undefined,
      time: next.time === values.time ? current.time : undefined,
      location:
        next.location === values.location ? current.location : undefined,
    }));
  };

  const validate = (): EventFormErrors => {
    const validation = validateEventForm(values);
    // The value of a half-filled time, such as "20:--", is empty, which would be saved as no time.
    if (timeInput.current?.validity.badInput) {
      validation.time = "Tímasetningin er ekki fyllt út að fullu.";
    }
    return validation;
  };

  const submitForm = async () => {
    if (submitting.current) {
      return;
    }

    setSaveError(null);

    const validation = validate();
    setErrors(validation);
    if (hasEventFormErrors(validation)) {
      return;
    }

    submitting.current = true;
    try {
      const saved = await onSave(buildSaveEventRequest(values));
      if (mounted.current) {
        onSavedNavigate(saved);
      }
    } catch (error) {
      if (isUnauthorizedError(error)) {
        onUnauthorized(mounted.current);
        return;
      }
      setSaveError(getEventErrorMessage(error));
    } finally {
      submitting.current = false;
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    submitForm();
  };

  return (
    <form className="event-edit-form" onSubmit={handleSubmit} noValidate>
      <fieldset className="event-edit-fields" disabled={isPending}>
        <div className="row gtr-uniform">
          <EventFields
            eventId={eventId}
            values={values}
            errors={errors}
            timeInput={timeInput}
            updateField={updateField}
            updateConnection={updateConnection}
          />
          <FormFooter mode={mode} isPending={isPending} saveError={saveError} />
        </div>
      </fieldset>
    </form>
  );
};

export default EventForm;
