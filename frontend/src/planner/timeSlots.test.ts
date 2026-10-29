import { expect, test } from "vitest";
import {
  clockText,
  dateLimits,
  dateText,
  neighbourSlots,
  slotIndex,
  timeSlots,
} from "./timeSlots";

test("61 slots from 06:00 to 21:00 every 15 minutes", () => {
  const slots = timeSlots();
  expect(slots).toHaveLength(61);
  expect(slots[0]).toBe("06:00");
  expect(slots[1]).toBe("06:15");
  expect(slots.at(-1)).toBe("21:00");
  expect(slots).toContain("15:00");
});

test("a time off the grid goes to the nearest slot, outside the day to the ends", () => {
  expect(timeSlots()[slotIndex("15:00")]).toBe("15:00");
  expect(timeSlots()[slotIndex("15:07")]).toBe("15:00");
  expect(timeSlots()[slotIndex("15:08")]).toBe("15:15");
  expect(slotIndex("03:00")).toBe(0);
  expect(slotIndex("23:30")).toBe(60);
});

test("neighbours are the slots 15 minutes before and after, inside the day", () => {
  expect(neighbourSlots("15:00")).toEqual(["14:45", "15:15"]);
  expect(neighbourSlots("06:00")).toEqual(["06:15"]);
  expect(neighbourSlots("21:00")).toEqual(["20:45"]);
});

test("clock text per language", () => {
  expect(clockText("15:30", "de")).toBe("15:30 Uhr");
  expect(clockText("06:00", "de")).toBe("06:00 Uhr");
  expect(clockText("15:30", "en")).toBe("3:30 pm");
  expect(clockText("06:00", "en")).toBe("6:00 am");
  expect(clockText("12:15", "en")).toBe("12:15 pm");
});

test("the date in the app's language, not the browser's", () => {
  expect(dateText("2026-10-29", "de")).toBe("Do., 29. Okt. 2026");
  expect(dateText("2026-10-29", "en")).toBe("Thu, Oct 29, 2026");
});

test("the date picker reaches from a year back to the end of the 10-day forecast", () => {
  expect(dateLimits("2026-10-29")).toEqual({
    min: "2025-10-29",
    max: "2026-11-08",
  });
  // across a month and a year end, and from a leap day
  expect(dateLimits("2026-12-28")).toEqual({
    min: "2025-12-28",
    max: "2027-01-07",
  });
  expect(dateLimits("2028-02-29")).toEqual({
    min: "2027-03-01",
    max: "2028-03-10",
  });
});
