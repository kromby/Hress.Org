import { FormEvent, SyntheticEvent, useEffect, useRef, useState } from "react";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { SaveEventRequest } from "../../../types/event";
import { toValidDate } from "../../../utils/validDate";
import {
  buildSaveEventRequest,
  createEmptyEventFormValues,
  DAYS_SHOWN_OPTIONS,
  EVENT_DESCRIPTION_MAX_LENGTH,
  EVENT_LOCATION_MAX_LENGTH,
  EVENT_NAME_MAX_LENGTH,
  EventFormErrors,
  EventFormValues,
  getEventErrorMessage,
  hasEventFormErrors,
  isUnauthorizedError,
  parseTypedDate,
  validateEventForm,
} from "../utils/eventForm";

export interface EventFormProps {
  mode: "create" | "edit";
  initialValues?: EventFormValues;
  isPending: boolean;
  onSave: (request: SaveEventRequest) => Promise<unknown>;
  onSavedNavigate: () => void;
  /** Signs the user out, and sends them to login if they are still on this page. */
  onUnauthorized: (isStillHere: boolean) => void;
}

// Dates are shown in the first format.
const DATE_FORMATS = ["dd.MM.yyyy", "d.M.yyyy"];

const FieldError = ({ id, message }: { id: string; message?: string }) =>
  message ? (
    <div id={id} className="error" role="alert">
      {message}
    </div>
  ) : null;

const getSubmitLabel = (
  mode: "create" | "edit",
  isPending: boolean
): string => {
  if (isPending) {
    return "Er að vista...";
  }
  return mode === "edit" ? "Vista breytingar" : "Vista";
};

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

  const updateField = <K extends keyof EventFormValues>(
    field: K,
    value: EventFormValues[K]
  ) => {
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

  // The date picker keeps the previous date when it can't read what is typed, so typed text is read here.
  const handleDateTyped = (event?: SyntheticEvent) => {
    if (event?.type === "change" && event.target instanceof HTMLInputElement) {
      updateField("date", parseTypedDate(event.target.value));
    }
  };

  const clearTime = () => {
    // A half-filled time is only in the input itself, not in the form's values.
    if (timeInput.current) {
      timeInput.current.value = "";
    }
    updateField("time", "");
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
          <div className="col-12">
            <label htmlFor="event-name">Nafn</label>
            <input
              id="event-name"
              type="text"
              maxLength={EVENT_NAME_MAX_LENGTH}
              value={values.name}
              onChange={(e) => updateField("name", e.target.value)}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? "event-name-error" : undefined}
            />
            <FieldError id="event-name-error" message={errors.name} />
          </div>

          <div className="col-12">
            <label htmlFor="event-description">Lýsing</label>
            <textarea
              id="event-description"
              rows={3}
              maxLength={EVENT_DESCRIPTION_MAX_LENGTH}
              value={values.description}
              onChange={(e) => updateField("description", e.target.value)}
              aria-invalid={Boolean(errors.description)}
              aria-describedby={
                errors.description ? "event-description-error" : undefined
              }
            />
            <FieldError
              id="event-description-error"
              message={errors.description}
            />
          </div>

          <div className="col-12">
            <label htmlFor="event-location">Staðsetning</label>
            <input
              id="event-location"
              type="text"
              maxLength={EVENT_LOCATION_MAX_LENGTH}
              value={values.location}
              onChange={(e) => updateField("location", e.target.value)}
              aria-invalid={Boolean(errors.location)}
              aria-describedby={
                errors.location ? "event-location-error" : undefined
              }
            />
            <FieldError id="event-location-error" message={errors.location} />
          </div>

          <div className="col-12">
            <label htmlFor="event-link">Hlekkur</label>
            <input
              id="event-link"
              type="text"
              value={values.link}
              onChange={(e) => updateField("link", e.target.value)}
            />
          </div>

          <div className="col-6 col-12-xsmall">
            <label htmlFor="event-date">Dagsetning</label>
            <DatePicker
              id="event-date"
              selected={toValidDate(values.date)}
              onChange={(picked: Date | null) =>
                updateField("date", toValidDate(picked))
              }
              onChangeRaw={handleDateTyped}
              dateFormat={DATE_FORMATS}
              strictParsing
              placeholderText="dd.mm.áááá"
              autoComplete="off"
              ariaInvalid={errors.date ? "true" : "false"}
              ariaDescribedBy={errors.date ? "event-date-error" : undefined}
            />
            <FieldError id="event-date-error" message={errors.date} />
          </div>

          <div className="col-6 col-12-xsmall">
            <label htmlFor="event-time">Klukkan (valfrjálst)</label>
            <div className="event-edit-time-row">
              <input
                id="event-time"
                ref={timeInput}
                type="time"
                value={values.time}
                onChange={(e) => updateField("time", e.target.value)}
                aria-invalid={Boolean(errors.time)}
                aria-describedby={errors.time ? "event-time-error" : undefined}
              />
              {values.time || errors.time ? (
                <button
                  type="button"
                  className="button small event-edit-time-clear"
                  onClick={clearTime}
                >
                  Hreinsa
                </button>
              ) : null}
            </div>
            <FieldError id="event-time-error" message={errors.time} />
          </div>

          <div className="col-6 col-12-xsmall">
            <label htmlFor="event-days-before">Sýna dögum áður</label>
            <select
              id="event-days-before"
              value={values.daysShownBefore}
              onChange={(e) =>
                updateField("daysShownBefore", Number(e.target.value))
              }
              aria-invalid={Boolean(errors.daysShownBefore)}
              aria-describedby={
                errors.daysShownBefore ? "event-days-before-error" : undefined
              }
            >
              {DAYS_SHOWN_OPTIONS.map((days) => (
                <option key={days} value={days}>
                  {days}
                </option>
              ))}
            </select>
            <FieldError
              id="event-days-before-error"
              message={errors.daysShownBefore}
            />
          </div>

          <div className="col-12">
            <input
              id="event-private"
              type="checkbox"
              checked={values.isPrivate}
              onChange={(e) => updateField("isPrivate", e.target.checked)}
            />
            <label htmlFor="event-private">Aðeins fyrir innskráða</label>
          </div>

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
                  <button
                    className="button"
                    type="button"
                    onClick={() => submitForm(true)}
                  >
                    Vista og skrá annan
                  </button>
                </li>
              ) : null}
            </ul>
          </div>
        </div>
      </fieldset>
    </form>
  );
};

export default EventForm;
