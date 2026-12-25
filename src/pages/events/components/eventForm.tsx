import { FormEvent, useEffect, useRef, useState } from "react";
import { SaveEventRequest } from "../../../types/event";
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
  initialValues?: EventFormValues;
  isPending: boolean;
  onSave: (request: SaveEventRequest) => Promise<unknown>;
  onSavedNavigate: () => void;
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
  savedNotice,
  saveError,
  onSaveAnother,
}: {
  mode: "create" | "edit";
  isPending: boolean;
  savedNotice: string | null;
  saveError: string | null;
  onSaveAnother: () => void;
}) => (
  <div className="col-12">
    {savedNotice ? (
      <div className="event-edit-success" role="status">
        {savedNotice}
      </div>
    ) : null}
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
      {mode === "create" ? (
        <li>
          <button className="button" type="button" onClick={onSaveAnother}>
            Vista og skrá annan
          </button>
        </li>
      ) : null}
    </ul>
  </div>
);

const EventForm = ({
  mode,
  initialValues,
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
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  // isPending only flips after a re-render; this guards against a fast double submit.
  const submitting = useRef(false);
  const mounted = useRef(true);
  const timeInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const updateField: UpdateEventField = (field, value) => {
    setValues((current) => ({ ...current, [field]: value }));
    setSavedNotice(null);
    setSaveError(null);
    if (field in errors) {
      setErrors((current) =>
        current[field as keyof EventFormErrors]
          ? { ...current, [field]: undefined }
          : current
      );
    }
  };

  const validate = (): EventFormErrors => {
    const validation = validateEventForm(values);
    // The value of a half-filled time, such as "20:--", is empty, which would be saved as no time.
    if (timeInput.current?.validity.badInput) {
      validation.time = "Tímasetningin er ekki fyllt út að fullu.";
    }
    return validation;
  };

  const submitForm = async (createAnother: boolean) => {
    if (submitting.current) {
      return;
    }

    setSavedNotice(null);
    setSaveError(null);

    const validation = validate();
    setErrors(validation);
    if (hasEventFormErrors(validation)) {
      return;
    }

    submitting.current = true;
    try {
      await onSave(buildSaveEventRequest(values));
      if (createAnother) {
        setValues(createEmptyEventFormValues());
        setErrors({});
        setSavedNotice("Viðburður vistaður!");
      } else if (mounted.current) {
        onSavedNavigate();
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
    submitForm(false);
  };

  return (
    <form className="event-edit-form" onSubmit={handleSubmit} noValidate>
      <fieldset className="event-edit-fields" disabled={isPending}>
        <div className="row gtr-uniform">
          <EventFields
            values={values}
            errors={errors}
            timeInput={timeInput}
            updateField={updateField}
          />
          <FormFooter
            mode={mode}
            isPending={isPending}
            savedNotice={savedNotice}
            saveError={saveError}
            onSaveAnother={() => submitForm(true)}
          />
        </div>
      </fieldset>
    </form>
  );
};

export default EventForm;
