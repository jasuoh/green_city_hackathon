import { expect, test } from "vitest";
import { t } from "../i18n";
import { dataNoticeKey } from "./dataNoticeModel";

test("full data: no notice", () => {
  expect(dataNoticeKey({ status: "ok", data: "full" })).toBeNull();
});

test("sample: only the city centre", () => {
  expect(dataNoticeKey({ status: "ok", data: "sample" })).toBe("dataSample");
  expect(t("en", "dataSample")).toMatch(/city centre/);
});

test("missing data or no backend: routes are not available", () => {
  expect(dataNoticeKey({ status: "ok", data: "missing" })).toBe("dataMissing");
  expect(dataNoticeKey(null)).toBe("dataMissing");
});
