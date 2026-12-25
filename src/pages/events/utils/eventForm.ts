import { SaveEventRequest } from "../../../types/event";
import { toValidDate } from "../../../utils/validDate";
import { toWallClockString } from "../../../utils/wallClock";

export const EVENT_NAME_MAX_LENGTH = 42;
export const EVENT_DESCRIPTION_MAX_LENGTH = 100;
export const EVENT_LOCATION_MAX_LENGTH = 50;
export const MIN_DAYS_SHOWN_BEFORE = 1;
export const MAX_DAYS_SHOWN_BEFORE = 90;
export const DEFAULT_DAYS_SHOWN_BEFORE = 6;
export const MIN_EVENT_YEAR = 2000;

export const DAYS_SHOWN_OPTIONS: number[] = Array.from(
  { length: MAX_DAYS_SHOWN_BEFORE - MIN_DAYS_SHOWN_BEFORE + 1 },
  (_, index) => MIN_DAYS_SHOWN_BEFORE + index
);

export interface EventFormValues {
  name: string;
  description: string;
  location: string;
  link: string;
  date: Date | null;
  time: string;
  daysShownBefore: number;
  isPrivate: boolean;
}

export interface EventFormErrors {
  name?: string;
  description?: string;
  location?: string;
  date?: string;
  time?: string;
  daysShownBefore?: string;
}

export const createEmptyEventFormValues = (): EventFormValues => ({
  name: "",
  description: "",
  location: "",
  link: "",
  date: null,
  time: "",
  daysShownBefore: DEFAULT_DAYS_SHOWN_BEFORE,
  isPrivate: false,
});

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const isValidTimeInput = (value: string): boolean => {
  const trimmed = value.trim();
  return trimmed === "" || TIME_RE.test(trimmed);
};

/**
 * Combines a chosen local calendar Date and optional "HH:MM" time into a wall-clock
 * string ("YYYY-MM-DDTHH:MM:00") with no time zone. Empty time becomes 00:00.
 */
export const combineWallClockDate = (date: Date, time: string): string => {
  const datePart = toWallClockString(date).slice(0, 10);
  const trimmed = time.trim();
  const match = TIME_RE.exec(trimmed);
  if (!match) {
    return `${datePart}T00:00:00`;
  }
  return `${datePart}T${match[1]}:${match[2]}:00`;
};

const validateTextFields = (
  values: EventFormValues,
  errors: EventFormErrors
): void => {
  const trimmedName = values.name.trim();
  if (!trimmedName) {
    errors.name = "Nafn vantar.";
  } else if (trimmedName.length > EVENT_NAME_MAX_LENGTH) {
    errors.name = `Nafn má að hámarki vera ${EVENT_NAME_MAX_LENGTH} stafir.`;
  }

  if (values.description.trim().length > EVENT_DESCRIPTION_MAX_LENGTH) {
    errors.description = `Lýsing má að hámarki vera ${EVENT_DESCRIPTION_MAX_LENGTH} stafir.`;
  }

  if (values.location.trim().length > EVENT_LOCATION_MAX_LENGTH) {
    errors.location = `Staðsetning má að hámarki vera ${EVENT_LOCATION_MAX_LENGTH} stafir.`;
  }
};

const validateScheduleFields = (
  values: EventFormValues,
  errors: EventFormErrors
): void => {
  const validDate = toValidDate(values.date);
  if (!validDate) {
    errors.date = "Dagsetning vantar.";
  } else if (validDate.getFullYear() < MIN_EVENT_YEAR) {
    errors.date = `Ártal má ekki vera fyrir ${MIN_EVENT_YEAR}.`;
  }

  if (!isValidTimeInput(values.time)) {
    errors.time = "Tímasetning þarf að vera á sniðinu HH:MM.";
  }

  const days = values.daysShownBefore;
  if (
    !Number.isInteger(days) ||
    days < MIN_DAYS_SHOWN_BEFORE ||
    days > MAX_DAYS_SHOWN_BEFORE
  ) {
    errors.daysShownBefore = `Fjöldi daga þarf að vera á bilinu ${MIN_DAYS_SHOWN_BEFORE}–${MAX_DAYS_SHOWN_BEFORE}.`;
  }
};

export const validateEventForm = (values: EventFormValues): EventFormErrors => {
  const errors: EventFormErrors = {};
  validateTextFields(values, errors);
  validateScheduleFields(values, errors);
  return errors;
};

export const hasEventFormErrors = (errors: EventFormErrors): boolean =>
  Object.values(errors).some(Boolean);

export const buildSaveEventRequest = (
  values: EventFormValues
): SaveEventRequest => ({
  name: values.name.trim(),
  description: values.description.trim(),
  location: values.location.trim(),
  link: values.link.trim(),
  date: combineWallClockDate(values.date as Date, values.time),
  daysShownBefore: values.daysShownBefore,
  isPublic: !values.isPrivate,
});

interface HttpErrorShape {
  message?: string;
  response?: {
    status?: number;
    data?: unknown;
  };
}

export const isUnauthorizedError = (error: unknown): boolean =>
  (error as HttpErrorShape | null)?.response?.status === 401;

export const getEventErrorMessage = (error: unknown): string => {
  const httpError = error as HttpErrorShape | null;
  const status = httpError?.response?.status;
  const data = httpError?.response?.data;

  if (typeof data === "string" && data.trim()) {
    return data.trim();
  }
  if (
    typeof data === "object" &&
    data !== null &&
    "error" in data &&
    typeof (data as { error?: unknown }).error === "string"
  ) {
    return (data as { error: string }).error;
  }
  if (status === 404) {
    return "Viðburður fannst ekki.";
  }
  if (status === 403) {
    return "Þú hefur ekki heimild til að breyta þessum viðburði.";
  }
  return httpError?.message || "Óþekkt villa";
};
