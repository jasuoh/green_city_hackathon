import { expect, test } from "vitest";
import { afterRoute } from "./sheetTrip";

test("the first route for a start and destination closes the sheet", () => {
  expect(afterRoute("", "A|B", true)).toEqual({ shown: "A|B", collapse: true });
  expect(afterRoute("A|B", "A|C", true)).toEqual({
    shown: "A|C",
    collapse: true,
  });
});

test("a new route for the same trip (time, mode, season) leaves the sheet as it is", () => {
  expect(afterRoute("A|B", "A|B", true)).toEqual({
    shown: "A|B",
    collapse: false,
  });
});

test("once the route is gone, the same trip counts as new again", () => {
  const gone = afterRoute("A|B", "A|C", false);
  expect(gone).toEqual({ shown: "", collapse: false });
  expect(afterRoute(gone.shown, "A|B", true).collapse).toBe(true);
});
