import { ConnectionOption, EventConnection } from "../../../types/event";
import {
  EventFormValues,
  extractEventTime,
  parseWallClockToLocalDate,
} from "./eventForm";

export type ChosenConnection = EventConnection &
  Partial<Pick<ConnectionOption, "date" | "location">>;

/** Names what to connect a new event to in the address of the form, such as "hardhead-123". */
export const CONNECT_PARAM = "connect";

export const connectionKey = ({
  type,
  id,
}: Pick<EventConnection, "type" | "id">) => `${type}-${id}`;

export const newConnectedEventPath = (
  connection: Pick<EventConnection, "type" | "id">
) => `/events/new?${CONNECT_PARAM}=${connectionKey(connection)}`;

/** The values that a night or party has filled in. The fields it left alone are empty. */
export type FilledFields = Pick<EventFormValues, "date" | "time" | "location">;

export const NOTHING_FILLED: FilledFields = {
  date: null,
  time: "",
  location: "",
};

// The date is left out when only the month is known.
const getFields = (chosen: ChosenConnection | null): FilledFields => ({
  date: parseWallClockToLocalDate(chosen?.date),
  time: chosen?.date ? extractEventTime({ date: chosen.date }) : "",
  location: chosen?.location?.trim() ?? "",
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
  previouslyFilled: FilledFields,
  chosen: ChosenConnection | null
): { values: EventFormValues; filled: FilledFields } => {
  const fields = getFields(chosen);
  const fillOr = <K extends keyof FilledFields>(
    field: K,
    typed: FilledFields
  ): FilledFields[K] =>
    !values[field] || isSame(values[field], previouslyFilled[field])
      ? fields[field]
      : typed[field];

  return {
    values: {
      ...values,
      connectedTo: chosen,
      date: fillOr("date", values),
      time: fillOr("time", values),
      location: fillOr("location", values),
    },
    filled: {
      date: fillOr("date", NOTHING_FILLED),
      time: fillOr("time", NOTHING_FILLED),
      location: fillOr("location", NOTHING_FILLED),
    },
  };
};
