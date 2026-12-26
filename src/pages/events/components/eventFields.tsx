import { ReactNode, RefObject, SyntheticEvent } from "react";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import { toValidDate } from "../../../utils/validDate";
import {
  DAYS_SHOWN_OPTIONS,
  EVENT_DESCRIPTION_MAX_LENGTH,
  EVENT_LOCATION_MAX_LENGTH,
  EVENT_NAME_MAX_LENGTH,
  EventFormErrors,
  EventFormValues,
  parseTypedDate,
} from "../utils/eventForm";
import { ChosenConnection } from "../utils/eventConnection";
import ConnectionField from "./connectionField";

export type UpdateEventField = <K extends keyof EventFormValues>(
  field: K,
  value: EventFormValues[K]
) => void;

export interface EventFieldsProps {
  eventId?: number;
  values: EventFormValues;
  errors: EventFormErrors;
  timeInput: RefObject<HTMLInputElement | null>;
  updateField: UpdateEventField;
  updateConnection: (chosen: ChosenConnection | null) => void;
}

// Dates are shown in the first format.
const DATE_FORMATS = ["dd.MM.yyyy", "d.M.yyyy"];

const FULL_WIDTH = "col-12";
const HALF_WIDTH = "col-6 col-12-xsmall";

/** Ties an input to the error shown below it by Field. */
const errorProps = (id: string, error?: string) => ({
  "aria-invalid": Boolean(error),
  "aria-describedby": error ? `${id}-error` : undefined,
});

const Field = ({
  id,
  label,
  error,
  className = FULL_WIDTH,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  className?: string;
  children: ReactNode;
}) => (
  <div className={className}>
    <label htmlFor={id}>{label}</label>
    {children}
    {error ? (
      <div id={`${id}-error`} className="error" role="alert">
        {error}
      </div>
    ) : null}
  </div>
);

type FieldProps = Pick<EventFieldsProps, "values" | "errors" | "updateField">;

const NameFields = ({ values, errors, updateField }: FieldProps) => (
  <>
    <Field id="event-name" label="Nafn" error={errors.name}>
      <input
        id="event-name"
        type="text"
        maxLength={EVENT_NAME_MAX_LENGTH}
        value={values.name}
        onChange={(e) => updateField("name", e.target.value)}
        {...errorProps("event-name", errors.name)}
      />
    </Field>
    <Field id="event-description" label="Lýsing" error={errors.description}>
      <textarea
        id="event-description"
        rows={6}
        maxLength={EVENT_DESCRIPTION_MAX_LENGTH}
        value={values.description}
        onChange={(e) => updateField("description", e.target.value)}
        {...errorProps("event-description", errors.description)}
      />
    </Field>
  </>
);

const PlaceFields = ({ values, errors, updateField }: FieldProps) => (
  <>
    <Field id="event-location" label="Staðsetning" error={errors.location}>
      <input
        id="event-location"
        type="text"
        maxLength={EVENT_LOCATION_MAX_LENGTH}
        value={values.location}
        onChange={(e) => updateField("location", e.target.value)}
        {...errorProps("event-location", errors.location)}
      />
    </Field>
    <Field id="event-link" label="Hlekkur">
      <input
        id="event-link"
        type="text"
        value={values.link}
        onChange={(e) => updateField("link", e.target.value)}
      />
    </Field>
  </>
);

const DateField = ({ values, errors, updateField }: FieldProps) => {
  // The date picker keeps the previous date when it can't read what is typed, so typed text is read here.
  const handleTyped = (event?: SyntheticEvent) => {
    if (event?.type === "change" && event.target instanceof HTMLInputElement) {
      updateField("date", parseTypedDate(event.target.value));
    }
  };

  return (
    <Field
      id="event-date"
      label="Dagsetning"
      error={errors.date}
      className={HALF_WIDTH}
    >
      <DatePicker
        id="event-date"
        selected={toValidDate(values.date)}
        onChange={(picked: Date | null) =>
          updateField("date", toValidDate(picked))
        }
        onChangeRaw={handleTyped}
        dateFormat={DATE_FORMATS}
        strictParsing
        placeholderText="dd.mm.áááá"
        autoComplete="off"
        ariaInvalid={errors.date ? "true" : "false"}
        ariaDescribedBy={errors.date ? "event-date-error" : undefined}
      />
    </Field>
  );
};

const TimeField = ({
  values,
  errors,
  timeInput,
  updateField,
}: FieldProps & Pick<EventFieldsProps, "timeInput">) => {
  const clearTime = () => {
    // A half-filled time is only in the input itself, not in the form's values.
    if (timeInput.current) {
      timeInput.current.value = "";
    }
    updateField("time", "");
  };

  return (
    <Field
      id="event-time"
      label="Klukkan (valfrjálst)"
      error={errors.time}
      className={HALF_WIDTH}
    >
      <div className="event-edit-time-row">
        <input
          id="event-time"
          ref={timeInput}
          type="time"
          value={values.time}
          onChange={(e) => updateField("time", e.target.value)}
          {...errorProps("event-time", errors.time)}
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
    </Field>
  );
};

const DaysField = ({ values, errors, updateField }: FieldProps) => (
  <Field
    id="event-days-before"
    label="Sýna dögum áður"
    error={errors.daysShownBefore}
    className={HALF_WIDTH}
  >
    <select
      id="event-days-before"
      value={values.daysShownBefore}
      onChange={(e) => updateField("daysShownBefore", Number(e.target.value))}
      {...errorProps("event-days-before", errors.daysShownBefore)}
    >
      {DAYS_SHOWN_OPTIONS.map((days) => (
        <option key={days} value={days}>
          {days}
        </option>
      ))}
    </select>
  </Field>
);

const EventFields = ({
  eventId,
  values,
  errors,
  timeInput,
  updateField,
  updateConnection,
}: EventFieldsProps) => {
  const shared = { values, errors, updateField };

  return (
    <>
      <NameFields {...shared} />
      {/* Above the fields that it fills in. */}
      <ConnectionField
        eventId={eventId}
        value={values.connectedTo}
        onChange={updateConnection}
      />
      <PlaceFields {...shared} />
      <DateField {...shared} />
      <TimeField {...shared} timeInput={timeInput} />
      <DaysField {...shared} />
    </>
  );
};

export default EventFields;
