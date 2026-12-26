import {
  buildSaveEventRequest,
  combineWallClockDate,
  computeDaysShownBefore,
  createEmptyEventFormValues,
  eventToFormValues,
  extractEventTime,
  getEventErrorMessage,
  hasEventFormErrors,
  isUnauthorizedError,
  parseEventId,
  parseTypedDate,
  parseWallClockToLocalDate,
  validateEventForm,
} from "./eventForm";

describe("eventForm utilities", () => {
  it("parses route ids strictly as positive safe integers", () => {
    expect(parseEventId()).toEqual({
      isEdit: false,
      isInvalid: false,
    });
    expect(parseEventId("42")).toEqual({
      isEdit: true,
      eventId: 42,
      isInvalid: false,
    });
    expect(parseEventId("abc")).toEqual({ isEdit: true, isInvalid: true });
    expect(parseEventId("42abc")).toEqual({ isEdit: true, isInvalid: true });
    expect(parseEventId("0")).toEqual({ isEdit: true, isInvalid: true });
    expect(parseEventId("-5")).toEqual({ isEdit: true, isInvalid: true });
    expect(parseEventId("12.5")).toEqual({ isEdit: true, isInvalid: true });
    expect(parseEventId("1e2")).toEqual({ isEdit: true, isInvalid: true });
  });

  it("combines date and optional time into wall-clock strings without timezone", () => {
    const date = new Date(2026, 10, 20, 12, 30, 0);
    expect(combineWallClockDate(date, "")).toBe("2026-11-20T00:00:00");
    expect(combineWallClockDate(date, "   ")).toBe("2026-11-20T00:00:00");
    expect(combineWallClockDate(date, "20:00")).toBe("2026-11-20T20:00:00");
    expect(combineWallClockDate(date, "09:05")).toBe("2026-11-20T09:05:00");
  });

  it("computes days shown before from calendar days across DST transitions and clamps to 1-90", () => {
    // Spans both US (March 8) and EU (March 29) spring-forward DST dates and autumn fall-back dates.
    expect(
      computeDaysShownBefore("2026-03-31T20:00:00", "2026-03-25T00:00:00")
    ).toBe(6);
    expect(
      computeDaysShownBefore("2026-03-10T08:00:00", "2026-03-06T23:30:00")
    ).toBe(4);
    expect(
      computeDaysShownBefore("2026-11-03T19:00:00", "2026-10-24T00:00:00")
    ).toBe(10);

    // Clamping outside 1-90.
    expect(
      computeDaysShownBefore("2026-11-20T20:00:00", "2026-11-20T00:00:00")
    ).toBe(1);
    expect(
      computeDaysShownBefore("2026-11-20T20:00:00", "2026-11-25T00:00:00")
    ).toBe(1);
    expect(
      computeDaysShownBefore("2026-11-20T20:00:00", "2026-05-01T00:00:00")
    ).toBe(90);

    // Missing or invalid shownFrom falls back to default 6.
    expect(computeDaysShownBefore("2026-11-20T20:00:00")).toBe(6);
    expect(computeDaysShownBefore("2026-11-20T20:00:00", "invalid")).toBe(6);
  });

  it("extracts event time cleanly and treats midnight as empty", () => {
    expect(extractEventTime({ date: "2026-11-20T00:00:00" })).toBe("");
    expect(
      extractEventTime({
        date: "2026-11-20T20:00:00",
      })
    ).toBe("20:00");
    expect(
      extractEventTime({
        date: "2026-11-20T09:05:00",
      })
    ).toBe("09:05");
  });

  it("reads typed dates as day.month.year and never guesses", () => {
    expect(parseTypedDate("5.12.2026")).toEqual(new Date(2026, 11, 5));
    expect(parseTypedDate(" 05.12.2026 ")).toEqual(new Date(2026, 11, 5));
    ["31.11.2026", "05/12/2026", "2026-11-20", "5.12", "5.12.26", ""].forEach(
      (text) => expect(parseTypedDate(text)).toBeNull()
    );
  });

  it("hydrates EventDetail into EventFormValues", () => {
    const localDate = parseWallClockToLocalDate("2026-11-20T20:00:00");
    expect(localDate?.getFullYear()).toBe(2026);
    expect(localDate?.getMonth()).toBe(10);
    expect(localDate?.getDate()).toBe(20);

    const fullValues = eventToFormValues({
      id: 7,
      name: "Fundur",
      description: "Lýsing",
      location: "Salur",
      link: "/hardhead/250",
      date: "2026-11-20T20:30:00",
      startTimeString: "20:30",
      shownFrom: "2026-11-10T00:00:00",
    });

    expect(fullValues.name).toBe("Fundur");
    expect(fullValues.description).toBe("Lýsing");
    expect(fullValues.location).toBe("Salur");
    expect(fullValues.link).toBe("/hardhead/250");
    expect(fullValues.time).toBe("20:30");
    expect(fullValues.daysShownBefore).toBe(10);

    const sparseValues = eventToFormValues({
      id: 8,
      name: "Opinn viðburður",
      date: "2026-11-20T00:00:00",
      shownFrom: "2026-11-14T00:00:00",
    });
    expect(sparseValues.time).toBe("");
    expect(sparseValues.daysShownBefore).toBe(6);
  });

  it("validates required name and date, max lengths, year, time, and daysShownBefore", () => {
    const emptyErrors = validateEventForm(createEmptyEventFormValues());
    expect(emptyErrors.name).toBe("Nafn vantar.");
    expect(emptyErrors.date).toBe("Dagsetning vantar eða er ekki gild.");
    expect(hasEventFormErrors(emptyErrors)).toBe(true);

    const invalidValues = {
      name: "a".repeat(43),
      description: "b".repeat(1001),
      location: "c".repeat(51),
      link: "",
      date: new Date(1999, 11, 31),
      time: "25:99",
      daysShownBefore: 91,
      connectedTo: null,
    };
    const errors = validateEventForm(invalidValues);
    expect(errors.name).toContain("42");
    expect(errors.description).toContain("1000");
    expect(errors.location).toContain("50");
    expect(errors.date).toContain("2000");
    expect(errors.time).toBeDefined();
    expect(errors.daysShownBefore).toBeDefined();
  });

  it("accepts texts at their max lengths", () => {
    const errors = validateEventForm({
      ...createEmptyEventFormValues(),
      name: "a".repeat(42),
      description: "b".repeat(1000),
      location: "c".repeat(50),
      date: new Date(2026, 10, 20),
    });
    expect(hasEventFormErrors(errors)).toBe(false);
  });

  it("builds a SaveEventRequest with trimmed strings", () => {
    const req = buildSaveEventRequest({
      name: "  Harðhaus #250  ",
      description: "  Gaman  ",
      location: "  Heima  ",
      link: "  /hardhead/250  ",
      date: new Date(2026, 10, 20),
      time: "20:00",
      daysShownBefore: 14,
      connectedTo: {
        type: "hardhead",
        id: 123,
        name: "Harðhaus #250",
        href: "/hardhead/123",
      },
    });

    expect(req).toEqual({
      name: "Harðhaus #250",
      description: "Gaman",
      location: "Heima",
      link: "/hardhead/250",
      date: "2026-11-20T20:00:00",
      daysShownBefore: 14,
      connectedTo: { type: "hardhead", id: 123 },
    });
  });

  it("shows 400 messages from the API, Icelandic text for other errors, and detects 401", () => {
    expect(isUnauthorizedError({ response: { status: 401 } })).toBe(true);
    expect(isUnauthorizedError({ response: { status: 400 } })).toBe(false);

    expect(
      getEventErrorMessage({
        response: { status: 400, data: "Link scheme is not allowed." },
      })
    ).toBe("Link scheme is not allowed.");
    expect(getEventErrorMessage({ response: { status: 404 } })).toBe(
      "Viðburður fannst ekki."
    );
    expect(
      getEventErrorMessage({ response: { status: 500, data: "<html>" } })
    ).toBe("Óvænt villa kom upp. Reyndu aftur.");
    expect(getEventErrorMessage(new Error("Network Error"))).toBe(
      "Óvænt villa kom upp. Reyndu aftur."
    );
  });
});
