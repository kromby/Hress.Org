import { ConnectionOption } from "../../../types/event";
import {
  EventFormValues,
  extractEventTime,
  parseWallClockToLocalDate,
} from "./eventForm";

type FilledFields = Pick<EventFormValues, "date" | "time" | "location">;

const EMPTY: FilledFields = { date: null, time: "", location: "" };

// The date is left out when only the month is known.
const getFilledFields = (option: ConnectionOption | null): FilledFields => ({
  date: parseWallClockToLocalDate(option?.date),
  time: option?.date ? extractEventTime({ date: option.date }) : "",
  location: option?.location?.trim() ?? "",
});

const isSame = (a: Date | string | null, b: Date | string | null) =>
  a instanceof Date && b instanceof Date
    ? a.getTime() === b.getTime()
    : a === b;

/**
 * Connects a new event to a night or party, and fills in when and where it is. Fields that the user
 * has filled in are left alone, but what the previously chosen one filled in is replaced.
 */
export const chooseConnection = (
  values: EventFormValues,
  previous: ConnectionOption | null,
  chosen: ConnectionOption | null
): EventFormValues => {
  const before = getFilledFields(previous);
  const after = getFilledFields(chosen);
  const pick = <K extends keyof FilledFields>(field: K): FilledFields[K] =>
    isSame(values[field], EMPTY[field]) || isSame(values[field], before[field])
      ? after[field]
      : values[field];

  return {
    ...values,
    connectedTo: chosen,
    date: pick("date"),
    time: pick("time"),
    location: pick("location"),
  };
};
