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
  parseWallClockToLocalDate,
  validateEventForm,
} from "./eventForm";

describe("eventForm utilities", () => {
  it("parses route ids strictly as positive safe integers", () => {
    expect(parseEventId(undefined)).toEqual({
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
    expect(computeDaysShownBefore("2026-11-20T20:00:00", undefined)).toBe(6);
    expect(computeDaysShownBefore("2026-11-20T20:00:00", "invalid")).toBe(6);
  });

  it("extracts event time cleanly and treats midnight as empty", () => {
    expect(extractEventTime({ date: "2026-11-20T00:00:00" })).toBe("");
    expect(
      extractEventTime({
        date: "2026-11-20T00:00:00",
        startTimeString: "00:00",
      })
    ).toBe("");
    expect(
      extractEventTime({
        date: "2026-11-20T20:00:00",
        startTimeString: "20:00",
      })
    ).toBe("20:00");
    expect(
      extractEventTime({
        date: "2026-11-20T09:05:00",
      })
    ).toBe("09:05");
    expect(
      extractEventTime({
        date: "2026-11-20T00:00:00",
        startTimeString: "9:05",
      })
    ).toBe("09:05");
  });

  it("hydrates EventDetail into EventFormValues including omitted isPublic as private", () => {
    const localDate = parseWallClockToLocalDate("2026-11-20T20:00:00");
    expect(localDate?.getFullYear()).toBe(2026);
    expect(localDate?.getMonth()).toBe(10);
    expect(localDate?.getDate()).toBe(20);

    const privateValues = eventToFormValues({
      id: 7,
      name: "Lokaður fundur",
      description: "Lýsing",
      location: "Salur",
      link: "/hardhead/250",
      date: "2026-11-20T20:30:00",
      startTimeString: "20:30",
      shownFrom: "2026-11-10T00:00:00",
    });

    expect(privateValues.name).toBe("Lokaður fundur");
    expect(privateValues.description).toBe("Lýsing");
    expect(privateValues.location).toBe("Salur");
    expect(privateValues.link).toBe("/hardhead/250");
    expect(privateValues.time).toBe("20:30");
    expect(privateValues.daysShownBefore).toBe(10);
    expect(privateValues.isPrivate).toBe(true);

    const publicValues = eventToFormValues({
      id: 8,
      name: "Opinn viðburður",
      date: "2026-11-20T00:00:00",
      isPublic: true,
      shownFrom: "2026-11-14T00:00:00",
    });
    expect(publicValues.isPrivate).toBe(false);
    expect(publicValues.time).toBe("");
    expect(publicValues.daysShownBefore).toBe(6);
  });

  it("validates required name and date, max lengths, year, time, and daysShownBefore", () => {
    const emptyErrors = validateEventForm(createEmptyEventFormValues());
    expect(emptyErrors.name).toBe("Nafn vantar.");
    expect(emptyErrors.date).toBe("Dagsetning vantar.");
    expect(hasEventFormErrors(emptyErrors)).toBe(true);

    const invalidValues = {
      name: "a".repeat(43),
      description: "b".repeat(101),
      location: "c".repeat(51),
      link: "",
      date: new Date(1999, 11, 31),
      time: "25:99",
      daysShownBefore: 91,
      isPrivate: false,
    };
    const errors = validateEventForm(invalidValues);
    expect(errors.name).toContain("42");
    expect(errors.description).toContain("100");
    expect(errors.location).toContain("50");
    expect(errors.date).toContain("2000");
    expect(errors.time).toBeDefined();
    expect(errors.daysShownBefore).toBeDefined();
  });

  it("builds a SaveEventRequest with trimmed strings and inverted isPrivate -> isPublic", () => {
    const req = buildSaveEventRequest({
      name: "  Harðhaus #250  ",
      description: "  Gaman  ",
      location: "  Heima  ",
      link: "  /hardhead/250  ",
      date: new Date(2026, 10, 20),
      time: "20:00",
      daysShownBefore: 14,
      isPrivate: true,
    });

    expect(req).toEqual({
      name: "Harðhaus #250",
      description: "Gaman",
      location: "Heima",
      link: "/hardhead/250",
      date: "2026-11-20T20:00:00",
      daysShownBefore: 14,
      isPublic: false,
    });
  });

  it("extracts plain-string 400 errors, object errors, 404, 403, and detects 401", () => {
    expect(isUnauthorizedError({ response: { status: 401 } })).toBe(true);
    expect(isUnauthorizedError({ response: { status: 400 } })).toBe(false);

    expect(
      getEventErrorMessage({
        response: { status: 400, data: "Link scheme is not allowed." },
      })
    ).toBe("Link scheme is not allowed.");
    expect(
      getEventErrorMessage({
        response: { status: 400, data: { error: "Bad input" } },
      })
    ).toBe("Bad input");
    expect(getEventErrorMessage({ response: { status: 404 } })).toBe(
      "Viðburður fannst ekki."
    );
    expect(getEventErrorMessage({ response: { status: 403 } })).toBe(
      "Þú hefur ekki heimild til að breyta þessum viðburði."
    );
    expect(getEventErrorMessage(new Error("Network down"))).toBe(
      "Network down"
    );
  });
});
