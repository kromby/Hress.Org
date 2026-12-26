import { ConnectionOption } from "../../../types/event";
import { chooseConnection, NOTHING_FILLED } from "./eventConnection";
import { createEmptyEventFormValues, EventFormValues } from "./eventForm";

const night: ConnectionOption = {
  type: "hardhead",
  id: 123,
  name: "Harðhaus #250",
  href: "/hardhead/123",
  date: "2027-01-15T20:00:00",
  dateString: "15. janúar 2027",
  location: "Bláskógar 3",
};
// Only the month is known, and nothing else.
const unscheduled: ConnectionOption = {
  type: "hardhead",
  id: 124,
  name: "Harðhaus #251",
  href: "/hardhead/124",
  dateString: "febrúar 2027",
};

// Chooses one after the other, as in the form.
const chooseAll = (
  values: EventFormValues,
  ...choices: (ConnectionOption | null)[]
) =>
  choices.reduce(
    (current, chosen) =>
      chooseConnection(current.values, current.filled, chosen),
    { values, filled: NOTHING_FILLED }
  ).values;

describe("chooseConnection", () => {
  it("fills in empty fields", () => {
    expect(chooseAll(createEmptyEventFormValues(), night)).toMatchObject({
      connectedTo: night,
      name: "",
      date: new Date(2027, 0, 15),
      time: "20:00",
      location: "Bláskógar 3",
    });
  });

  it("leaves the date empty when only the month is known", () => {
    expect(chooseAll(createEmptyEventFormValues(), unscheduled)).toMatchObject({
      date: null,
      time: "",
      location: "",
    });
  });

  it.each([
    ["differs from", new Date(2027, 0, 16), "18:00", "Heima"],
    ["is the same as", new Date(2027, 0, 15), "20:00", "Bláskógar 3"],
  ])(
    "never changes what the user has filled in when it %s what the night has",
    (_, date, time, location) => {
      const typed = { ...createEmptyEventFormValues(), date, time, location };
      const other = { ...night, id: 125, date: "2027-03-01T21:30:00" };

      [[night], [night, other], [night, unscheduled], [night, null]].forEach(
        (choices) =>
          expect(chooseAll(typed, ...choices)).toMatchObject({
            date,
            time,
            location,
          })
      );
    }
  );

  it("replaces what the previous night filled in, and removes it with the connection", () => {
    const empty = createEmptyEventFormValues();
    const other = { ...night, id: 125, date: "2027-03-01T21:30:00" };

    expect(chooseAll(empty, night, other)).toMatchObject({
      date: new Date(2027, 2, 1),
      time: "21:30",
      location: "Bláskógar 3",
    });
    expect(chooseAll(empty, night, other, null)).toEqual(empty);
  });
});
