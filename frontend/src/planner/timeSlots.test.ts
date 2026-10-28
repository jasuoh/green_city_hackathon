import { expect, test } from "vitest";
import { clockText, neighbourSlots, slotIndex, timeSlots } from "./timeSlots";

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
