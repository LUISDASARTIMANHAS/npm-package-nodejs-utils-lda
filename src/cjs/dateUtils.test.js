const {
  formatCurrentDate,
  getCurrentDate,
  getCurrentISOString,
  getUnixTimestamp,
  getUnixTimestampMs,
} = require("./dateUtils.cjs");

describe("date utilities", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2024-01-02T03:04:05.000Z"));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test("returns the current date and ISO timestamp", () => {
    expect(getCurrentDate().toISOString()).toBe("2024-01-02T03:04:05.000Z");
    expect(getCurrentISOString()).toBe("2024-01-02T03:04:05.000Z");
  });

  test("returns Unix timestamps with explicit seconds and milliseconds", () => {
    expect(getUnixTimestamp()).toBe(1704164645);
    expect(getUnixTimestampMs()).toBe(1704164645000);
  });

  test("formats the current date with the requested locale and options", () => {
    expect(
      formatCurrentDate("en-US", {
        timeZone: "UTC",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }),
    ).toBe("01/02/2024");
  });
});
