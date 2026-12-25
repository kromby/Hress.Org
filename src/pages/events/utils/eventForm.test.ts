import {
  buildSaveEventRequest,
  combineWallClockDate,
  createEmptyEventFormValues,
  getEventErrorMessage,
  hasEventFormErrors,
  isUnauthorizedError,
  validateEventForm,
} from "./eventForm";

describe("eventForm utilities", () => {
  it("combines date and optional time into wall-clock strings without timezone", () => {
    const date = new Date(2026, 10, 20, 12, 30, 0);
    expect(combineWallClockDate(date, "")).toBe("2026-11-20T00:00:00");
    expect(combineWallClockDate(date, "   ")).toBe("2026-11-20T00:00:00");
    expect(combineWallClockDate(date, "20:00")).toBe("2026-11-20T20:00:00");
    expect(combineWallClockDate(date, "09:05")).toBe("2026-11-20T09:05:00");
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
