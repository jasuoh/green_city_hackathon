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

test("demo area: from the city centre to 42 Heilbronn", () => {
  expect(dataNoticeKey({ status: "ok", data: "demo" })).toBe("dataDemo");
  expect(t("en", "dataDemo")).toMatch(/experimenta.*Harmonie.*42 Heilbronn/);
  expect(t("de", "dataDemo")).toMatch(/experimenta.*Harmonie.*42 Heilbronn/);
});

test("missing data or no backend: routes are not available", () => {
  expect(dataNoticeKey({ status: "ok", data: "missing" })).toBe("dataMissing");
  expect(dataNoticeKey(null)).toBe("dataMissing");
});
