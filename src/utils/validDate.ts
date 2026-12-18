/**
 * A usable Date, or null when the value is missing or is not a real date.
 * react-datepicker throws "RangeError: Invalid time value" when it is given an Invalid Date,
 * so pass dates through this before handing them to a picker.
 */
export const toValidDate = (value: unknown): Date | null => {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const date =
    value instanceof Date
      ? value
      : typeof value === "string" || typeof value === "number"
        ? new Date(value)
        : null;
  return date && !Number.isNaN(date.getTime()) ? date : null;
};
