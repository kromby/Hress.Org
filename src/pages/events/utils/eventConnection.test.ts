import { ConnectionOption } from "../../../types/event";
import { chooseConnection } from "./eventConnection";
import { createEmptyEventFormValues } from "./eventForm";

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

describe("chooseConnection", () => {
  it("fills in empty fields", () => {
    const values = chooseConnection(createEmptyEventFormValues(), null, night);

    expect(values).toMatchObject({
      connectedTo: night,
      name: "",
      date: new Date(2027, 0, 15),
      time: "20:00",
      location: "Bláskógar 3",
    });
  });

  it("leaves the date empty when only the month is known", () => {
    const values = chooseConnection(
      createEmptyEventFormValues(),
      null,
      unscheduled
    );

    expect(values).toMatchObject({ date: null, time: "", location: "" });
  });

  it("never changes what the user has filled in", () => {
    const typed = {
      ...createEmptyEventFormValues(),
      date: new Date(2027, 0, 16),
      time: "18:00",
      location: "Heima",
    };
    const expected = {
      date: typed.date,
      time: "18:00",
      location: "Heima",
    };

    const first = chooseConnection(typed, null, night);
    expect(first).toMatchObject(expected);
    const second = chooseConnection(first, night, unscheduled);
    expect(second).toMatchObject(expected);
    expect(chooseConnection(second, unscheduled, null)).toMatchObject(expected);
  });

  it("replaces what the previous night filled in, and removes it with the connection", () => {
    const first = chooseConnection(createEmptyEventFormValues(), null, night);
    const other = { ...night, id: 125, date: "2027-03-01T21:30:00" };
    const second = chooseConnection(first, night, other);
    expect(second).toMatchObject({
      date: new Date(2027, 2, 1),
      time: "21:30",
      location: "Bláskógar 3",
    });

    expect(chooseConnection(second, other, null)).toEqual(
      createEmptyEventFormValues()
    );
  });
});
